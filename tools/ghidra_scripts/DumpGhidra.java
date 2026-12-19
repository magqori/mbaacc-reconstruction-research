import java.io.FileOutputStream;
import java.io.OutputStreamWriter;
import java.io.PrintWriter;
import java.nio.charset.StandardCharsets;

import ghidra.app.cmd.disassemble.DisassembleCommand;
import ghidra.app.cmd.function.CreateFunctionCmd;
import ghidra.app.decompiler.DecompInterface;
import ghidra.app.decompiler.DecompileResults;
import ghidra.app.script.GhidraScript;
import ghidra.program.model.address.Address;
import ghidra.program.model.address.AddressSet;
import ghidra.program.model.listing.Function;
import ghidra.program.model.listing.Instruction;
import ghidra.program.model.listing.InstructionIterator;
import ghidra.program.model.listing.Listing;
import ghidra.program.model.listing.FlowOverride;

public class DumpGhidra extends GhidraScript {
    private static String hexPart(String value) {
        return value.startsWith("0x") || value.startsWith("0X") ? value.substring(2) : value;
    }

    @Override
    public void run() throws Exception {
        String[] args = getScriptArgs();
        if (args.length < 1) {
            throw new IllegalArgumentException("usage: DumpGhidra.java <output> <commands...>");
        }

        DecompInterface decompiler = null;
        try (PrintWriter out = new PrintWriter(new OutputStreamWriter(
                new FileOutputStream(args[0]), StandardCharsets.UTF_8))) {
            for (int i = 1; i < args.length; i++) {
                String arg = args[i];
                String[] parts = arg.split(":");
                String command = parts[0];

                if (command.equals("clear-noreturn") && parts.length >= 2) {
                    Address addr = toAddr("0x" + hexPart(parts[1]));
                    Function fn = getFunctionAt(addr);
                    if (fn == null) {
                        fn = getFunctionContaining(addr);
                    }
                    if (fn != null) {
                        fn.setNoReturn(false);
                        out.println("// clear-noreturn " + fn.getName() + " " + fn.getEntryPoint());
                    }
                } else if (command.equals("disasm") && parts.length >= 3) {
                    Address start = toAddr("0x" + hexPart(parts[1]));
                    Address end = toAddr("0x" + hexPart(parts[2]));
                    AddressSet set = new AddressSet(start, end);
                    DisassembleCommand cmd = new DisassembleCommand(set, null, true);
                    cmd.applyTo(currentProgram, monitor);
                    out.println("// disasm " + start + "-" + end + " => " + cmd.getDisassembledAddressSet());

                    Function fn = getFunctionContaining(start);
                    if (fn != null) {
                        CreateFunctionCmd.fixupFunctionBody(currentProgram, fn, monitor);
                    }

                    Listing listing = currentProgram.getListing();
                    for (Instruction insn : listing.getInstructions(set, true)) {
                        out.println(insn.getAddress() + ": " + insn.toString());
                    }
                } else if (command.equals("decomp") && parts.length >= 2) {
                    if (decompiler == null) {
                        decompiler = new DecompInterface();
                        decompiler.openProgram(currentProgram);
                    }
                    Address addr = toAddr("0x" + hexPart(parts[1]));
                    Function fn = getFunctionContaining(addr);
                    if (fn == null) {
                        fn = getFunctionAt(addr);
                    }
                    out.println("// ===== decompile " + addr + " =====");
                    if (fn == null) {
                        out.println("// no function");
                        continue;
                    }
                    out.println("// function " + fn.getName() + " " + fn.getEntryPoint());
                    DecompileResults result = decompiler.decompileFunction(fn, 120, monitor);
                    if (result != null && result.decompileCompleted() && result.getDecompiledFunction() != null) {
                        out.println(result.getDecompiledFunction().getC());
                    } else {
                        out.println("// decompile failed: "
                                + (result == null ? "null result" : result.getErrorMessage()));
                    }
                } else if (command.equals("func") && parts.length >= 2) {
                    Address addr = toAddr("0x" + hexPart(parts[1]));
                    Function fn = getFunctionAt(addr);
                    if (fn == null) {
                        CreateFunctionCmd cmd = new CreateFunctionCmd(addr);
                        cmd.applyTo(currentProgram, monitor);
                        fn = getFunctionAt(addr);
                    }
                    out.println("// func " + addr + " => " + (fn == null ? "null" : fn.getName()));
                } else if (command.equals("bodyrange") && parts.length >= 4) {
                    Address funcAddr = toAddr("0x" + hexPart(parts[1]));
                    Address start = toAddr("0x" + hexPart(parts[2]));
                    Address end = toAddr("0x" + hexPart(parts[3]));
                    Function fn = getFunctionAt(funcAddr);
                    if (fn == null) {
                        fn = getFunctionContaining(funcAddr);
                    }
                    if (fn != null) {
                        AddressSet body = new AddressSet(fn.getBody());
                        body.addRange(start, end);
                        fn.setBody(body);
                        out.println("// bodyrange " + fn.getName() + " => " + fn.getBody());
                    }
                } else if (command.equals("info") && parts.length >= 2) {
                    Address addr = toAddr("0x" + hexPart(parts[1]));
                    Function fn = getFunctionContaining(addr);
                    if (fn != null) {
                        out.println("// info " + addr + " fn=" + fn.getName()
                                + " noReturn=" + fn.hasNoReturn()
                                + " cc=" + fn.getCallingConventionName()
                                + " body=" + fn.getBody());
                    } else {
                        out.println("// info " + addr + " no function");
                    }
                    Instruction insn = getInstructionAt(addr);
                    if (insn != null) {
                        out.println("// flow " + insn.getFlowType() + " fallthrough=" + insn.getFallThrough());
                    }
                } else if (command.equals("fixflow") && parts.length >= 2) {
                    Address addr = toAddr("0x" + hexPart(parts[1]));
                    Instruction insn = getInstructionAt(addr);
                    if (insn != null) {
                        insn.setFlowOverride(FlowOverride.NONE);
                        insn.clearFallThroughOverride();
                        Instruction next = insn.getNext();
                        if (next != null) {
                            insn.setFallThrough(next.getAddress());
                        }
                        out.println("// fixflow " + addr + " => " + insn.getFlowType()
                                + " fallthrough=" + insn.getFallThrough());
                    }
                } else if (command.equals("fixcalls") && parts.length >= 2) {
                    Address target = toAddr("0x" + hexPart(parts[1]));
                    int fixed = 0;
                    Listing listing = currentProgram.getListing();
                    InstructionIterator it = listing.getInstructions(true);
                    while (it.hasNext()) {
                        Instruction insn = it.next();
                        if (!insn.getFlowType().isCall()) {
                            continue;
                        }
                        boolean targets = false;
                        for (Address flow : insn.getFlows()) {
                            if (flow.equals(target)) {
                                targets = true;
                                break;
                            }
                        }
                        if (!targets) {
                            continue;
                        }
                        insn.setFlowOverride(FlowOverride.NONE);
                        insn.clearFallThroughOverride();
                        Instruction next = insn.getNext();
                        if (next != null) {
                            insn.setFallThrough(next.getAddress());
                        }
                        fixed++;
                    }
                    out.println("// fixcalls " + target + " => " + fixed + " calls");
                }
            }
        } finally {
            if (decompiler != null) {
                decompiler.dispose();
            }
        }
    }
}
