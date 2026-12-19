import java.io.FileWriter;
import java.io.PrintWriter;
import java.util.ArrayList;
import java.util.List;

import ghidra.app.cmd.disassemble.DisassembleCommand;
import ghidra.app.cmd.function.CreateFunctionCmd;
import ghidra.app.script.GhidraScript;
import ghidra.program.model.address.Address;
import ghidra.program.model.address.AddressSet;
import ghidra.program.model.listing.FlowOverride;
import ghidra.program.model.listing.Function;
import ghidra.program.model.listing.FunctionIterator;
import ghidra.program.model.listing.FunctionManager;
import ghidra.program.model.listing.Instruction;
import ghidra.program.model.listing.InstructionIterator;
import ghidra.program.model.listing.Listing;
import ghidra.program.model.symbol.RefType;
import ghidra.program.model.symbol.FlowType;

public class RepairFlow extends GhidraScript {
    private Function callTarget(Instruction insn) {
        for (Address flow : insn.getFlows()) {
            Function f = getFunctionAt(flow);
            if (f == null) {
                f = getFunctionContaining(flow);
            }
            if (f != null) {
                return f;
            }
        }
        return null;
    }

    @Override
    public void run() throws Exception {
        String outPath = getScriptArgs().length > 0 ? getScriptArgs()[0] : "work/_repair_flow.txt";
        PrintWriter out = new PrintWriter(new FileWriter(outPath));
        Listing listing = currentProgram.getListing();
        FunctionManager fm = currentProgram.getFunctionManager();

        int cleared = 0;
        List<Function> funcs = new ArrayList<>();
        FunctionIterator fit = fm.getFunctions(true);
        while (fit.hasNext()) {
            funcs.add(fit.next());
        }
        for (Function fn : funcs) {
            String name = fn.getName();
            if ((name.equals("_free") || name.equals("__fload_withFB")) && fn.hasNoReturn()) {
                fn.setNoReturn(false);
                cleared++;
                out.println("clear-noreturn " + name + " " + fn.getEntryPoint());
            }
        }

        int fixedCalls = 0;
        int disassembledRanges = 0;
        int bodyFixups = 0;
        int rounds = 0;
        boolean progress = true;
        while (progress && rounds < 20) {
            progress = false;
            rounds++;
            int roundFixed = 0;
            int roundDisasm = 0;
            int roundBody = 0;
            for (Function fn : funcs) {
                if (fn.isExternal()) {
                    continue;
                }
                List<Address> returns = new ArrayList<>();
                InstructionIterator ii = listing.getInstructions(fn.getBody(), true);
                while (ii.hasNext()) {
                    Instruction insn = ii.next();
                    if (!insn.getFlowType().isCall()) {
                        continue;
                    }
                    Function target = callTarget(insn);
                    if (target == null || target.hasNoReturn()) {
                        continue;
                    }
                    Address ret = insn.getAddress().add(insn.getLength());
                    Address fall = insn.getFallThrough();
                    boolean listed = listing.getInstructionAt(ret) != null;
                    boolean inBody = fn.getBody().contains(ret);
                    boolean flowBad = insn.getFlowType() == RefType.CALL_TERMINATOR
                            || fall == null || !fall.equals(ret);
                    if (flowBad) {
                        insn.setFlowOverride(FlowOverride.NONE);
                        insn.clearFallThroughOverride();
                        fixedCalls++;
                        roundFixed++;
                        out.println("round " + rounds + " fixcall " + insn.getAddress() + " -> " + ret + " target=" + target.getName());
                    }
                    if (flowBad || !listed || !inBody) {
                        returns.add(ret);
                    }
                }
                if (returns.isEmpty()) {
                    continue;
                }
                String beforeBody = fn.getBody().toString();
                for (Address ret : returns) {
                    DisassembleCommand cmd = new DisassembleCommand(new AddressSet(ret, ret), null, true);
                    cmd.applyTo(currentProgram, monitor);
                    AddressSet added = cmd.getDisassembledAddressSet();
                    if (added != null && added.getNumAddresses() > 0) {
                        disassembledRanges++;
                        roundDisasm++;
                    }
                }
                CreateFunctionCmd.fixupFunctionBody(currentProgram, fn, monitor);
                String afterBody = fn.getBody().toString();
                if (!beforeBody.equals(afterBody)) {
                    bodyFixups++;
                    roundBody++;
                }
                if (!beforeBody.equals(afterBody) || roundDisasm > 0) {
                    progress = true;
                }
            }
            out.println("ROUND " + rounds + " fixedCalls=" + roundFixed + " disasm=" + roundDisasm + " bodyChanged=" + roundBody);
            if (roundFixed > 0 || roundDisasm > 0 || roundBody > 0) {
                progress = true;
            }
        }

        int tailCalls = 0;
        for (Function fn : funcs) {
            if (fn.isExternal() || fn.isThunk()) {
                continue;
            }
            InstructionIterator ji = listing.getInstructions(fn.getBody(), true);
            while (ji.hasNext()) {
                Instruction insn = ji.next();
                if (!"JMP".equalsIgnoreCase(insn.getMnemonicString())) {
                    continue;
                }
                Address[] flows = insn.getFlows();
                if (flows.length != 1) {
                    continue;
                }
                Address targetAddr = flows[0];
                Function targetFn = getFunctionAt(targetAddr);
                if (targetFn == null) {
                    continue;
                }
                if (!targetFn.getEntryPoint().equals(targetAddr)) {
                    continue;
                }
                if (targetAddr.equals(fn.getEntryPoint()) || fn.getBody().contains(targetAddr)) {
                    continue;
                }
                if (insn.getFlowOverride() == FlowOverride.NONE) {
                    insn.setFlowOverride(FlowOverride.CALL_RETURN);
                    tailCalls++;
                    out.println("tailcall " + insn.getAddress() + " in " + fn.getName() + " -> " + targetFn.getName());
                }
            }
        }
        Address missing = toAddr("0x004db690");
        Function missingFn = getFunctionAt(missing);
        if (missingFn == null) {
            CreateFunctionCmd cmd = new CreateFunctionCmd(missing);
            cmd.applyTo(currentProgram, monitor);
            missingFn = getFunctionAt(missing);
            out.println("create 004db690 => " + (missingFn == null ? "failed" : missingFn.getName() + " body=" + missingFn.getBody()));
            if (missingFn != null) {
                DisassembleCommand dcmd = new DisassembleCommand(new AddressSet(missing, missing), null, true);
                dcmd.applyTo(currentProgram, monitor);
                CreateFunctionCmd.fixupFunctionBody(currentProgram, missingFn, monitor);
                out.println("004db690 fixed body=" + missingFn.getBody() + " size=" + missingFn.getBody().getNumAddresses());
            }
        }

        out.println("SUMMARY clearedNoreturn=" + cleared + " fixedCalls=" + fixedCalls
                + " disassembledRanges=" + disassembledRanges + " bodyFixups=" + bodyFixups
                + " tailCalls=" + tailCalls + " rounds=" + rounds + " functionCountIncludingExternals=" + fm.getFunctionCount());
        out.close();
    }
}

