import java.io.FileWriter;
import java.io.PrintWriter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

import ghidra.app.script.GhidraScript;
import ghidra.program.model.address.Address;
import ghidra.program.model.listing.Function;
import ghidra.program.model.listing.FunctionIterator;
import ghidra.program.model.listing.Instruction;
import ghidra.program.model.listing.InstructionIterator;
import ghidra.program.model.listing.Listing;

public class ExportCalls extends GhidraScript {
    private static final class Key implements Comparable<Key> {
        final String from;
        final String to;
        final String kind;
        int count;
        Key(String from, String to, String kind) { this.from = from; this.to = to; this.kind = kind; }
        @Override public int compareTo(Key o) {
            int c = from.compareTo(o.from);
            if (c != 0) return c;
            c = to.compareTo(o.to);
            if (c != 0) return c;
            return kind.compareTo(o.kind);
        }
        @Override public boolean equals(Object o) { return o instanceof Key && compareTo((Key)o) == 0; }
        @Override public int hashCode() { return (from + "|" + to + "|" + kind).hashCode(); }
    }

    @Override
    public void run() throws Exception {
        String outCalls = getScriptArgs().length > 0 ? getScriptArgs()[0] : "work/_calls.tsv";
        String outThunks = getScriptArgs().length > 1 ? getScriptArgs()[1] : "work/_thunk_insns.tsv";
        Listing listing = currentProgram.getListing();
        Map<String, Function> entries = new HashMap<>();
        List<Function> funcs = new ArrayList<>();
        FunctionIterator fit = currentProgram.getFunctionManager().getFunctions(true);
        while (fit.hasNext()) {
            Function fn = fit.next();
            if (fn.isExternal()) continue;
            funcs.add(fn);
            entries.put(fn.getEntryPoint().toString(), fn);
        }
        Map<Key, Integer> counts = new TreeMap<>();
        try (PrintWriter tw = new PrintWriter(new FileWriter(outThunks))) {
            tw.println("caller\taddress\tbytes\tinstruction");
            for (Function fn : funcs) {
                if (fn.isThunk()) {
                    InstructionIterator ti = listing.getInstructions(fn.getBody(), true);
                    while (ti.hasNext()) {
                        Instruction insn = ti.next();
                        tw.println(fn.getEntryPoint() + "\t" + insn.getAddress() + "\t"
                            + bytesHex(insn.getBytes()) + "\t" + insn.toString().replace('\t',' '));
                    }
                }
                InstructionIterator ii = listing.getInstructions(fn.getBody(), true);
                while (ii.hasNext()) {
                    Instruction insn = ii.next();
                    if (insn.getFlowType().isCall()) {
                        for (Address fa : insn.getFlows()) {
                            Function target = entries.get(fa.toString());
                            if (target != null) {
                                Key key = new Key(fn.getEntryPoint().toString(), target.getEntryPoint().toString(), "call");
                                counts.put(key, counts.getOrDefault(key, 0) + 1);
                            }
                        }
                    }
                }
                if (fn.isThunk()) {
                    Function target = fn.getThunkedFunction(false);
                    if (target != null && !target.isExternal()) {
                        Key key = new Key(fn.getEntryPoint().toString(), target.getEntryPoint().toString(), "thunk");
                        counts.put(key, counts.getOrDefault(key, 0) + 1);
                    }
                }
            }
        }
        try (PrintWriter cw = new PrintWriter(new FileWriter(outCalls))) {
            cw.println("from\tfrom_name\tto\tto_name\tkind\tcount");
            for (Map.Entry<Key, Integer> e : counts.entrySet()) {
                Function from = entries.get(e.getKey().from);
                Function to = entries.get(e.getKey().to);
                cw.println(e.getKey().from + "\t" + from.getName() + "\t" + e.getKey().to + "\t" + to.getName()
                    + "\t" + e.getKey().kind + "\t" + e.getValue());
            }
        }
        println("wrote calls=" + counts.size() + " functions=" + funcs.size());
    }

    private static String bytesHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder();
        for (byte b : bytes) {
            if (sb.length() > 0) sb.append(' ');
            sb.append(String.format("%02x", b & 0xff));
        }
        return sb.toString();
    }
}

