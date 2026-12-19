import java.io.FileWriter;
import java.io.PrintWriter;
import ghidra.app.script.GhidraScript;
import ghidra.program.model.address.Address;
import ghidra.program.model.listing.Function;
import ghidra.program.model.listing.FunctionIterator;
import ghidra.program.model.listing.Instruction;
import ghidra.program.model.listing.Listing;

public class DumpLayout extends GhidraScript {
    @Override
    public void run() throws Exception {
        String outPath = getScriptArgs().length > 0 ? getScriptArgs()[0] : "work/_layout.tsv";
        PrintWriter out = new PrintWriter(new FileWriter(outPath));
        Listing listing = currentProgram.getListing();
        FunctionIterator fit = currentProgram.getFunctionManager().getFunctions(true);
        out.println("address\tname\tbody_size\tis_thunk\tthunk_target\tno_return\tranges\tfirst_insn\tlast_insn\tlast_flow\tlast_targets\tsignature");
        while (fit.hasNext()) {
            Function fn = fit.next();
            if (fn.isExternal()) continue;
            Instruction first = listing.getInstructionAt(fn.getEntryPoint());
            Instruction last = null;
            if (!fn.getBody().isEmpty()) {
                last = listing.getInstructionContaining(fn.getBody().getMaxAddress());
            }
            String firstText = first == null ? "" : first.toString();
            String lastText = last == null ? "" : last.toString();
            String lastFlow = last == null ? "" : last.getFlowType().toString();
            StringBuilder targets = new StringBuilder();
            if (last != null) {
                for (Address a : last.getFlows()) {
                    if (targets.length() > 0) targets.append(",");
                    targets.append(a);
                }
            }
            Function thunked = fn.getThunkedFunction(false);
            out.println(fn.getEntryPoint() + "\t" + fn.getName() + "\t" + fn.getBody().getNumAddresses()
                + "\t" + fn.isThunk() + "\t" + (thunked == null ? "" : thunked.getEntryPoint())
                + "\t" + fn.hasNoReturn() + "\t" + fn.getBody()
                + "\t" + firstText.replace('\t',' ') + "\t" + lastText.replace('\t',' ')
                + "\t" + lastFlow + "\t" + targets
                + "\t" + fn.getSignature().toString().replace('\t',' '));
        }
        out.close();
    }
}
