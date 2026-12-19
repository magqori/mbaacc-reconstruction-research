import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStreamWriter;
import java.io.PrintWriter;
import java.nio.charset.StandardCharsets;

import ghidra.app.decompiler.DecompInterface;
import ghidra.app.decompiler.DecompileResults;
import ghidra.app.script.GhidraScript;
import ghidra.program.model.listing.Function;
import ghidra.program.model.listing.FunctionIterator;
import ghidra.program.model.listing.FunctionManager;

public class ExportAll extends GhidraScript {
    @Override
    public void run() throws Exception {
        String[] args = getScriptArgs();
        if (args.length < 1) {
            throw new IllegalArgumentException("usage: ExportAll.java <output-directory>");
        }
        File outDir = new File(args[0]);
        if (!outDir.exists() && !outDir.mkdirs()) {
            throw new IllegalStateException("could not create output directory: " + outDir);
        }

        File cFile = new File(outDir, "MBAA.exe.decompiled.c");
        File indexFile = new File(outDir, "MBAA.exe.functions.csv");
        DecompInterface decompiler = new DecompInterface();
        decompiler.toggleCCode(true);
        decompiler.toggleSyntaxTree(true);
        decompiler.openProgram(currentProgram);

        int ok = 0;
        int failed = 0;
        int total = 0;
        int lineNumber = 1;
        try (PrintWriter cw = new PrintWriter(new OutputStreamWriter(
                new FileOutputStream(cFile), StandardCharsets.UTF_8));
             PrintWriter iw = new PrintWriter(new OutputStreamWriter(
                new FileOutputStream(indexFile), StandardCharsets.UTF_8))) {
            cw.println("// Decompiled MBAA.exe (Ghidra 12.1.4)");
            cw.println("// Functions are ordered by address. See MBAA.exe.functions.csv for an index.");
            cw.println();
            lineNumber += 3;
            iw.println("address,name,signature,body_size,status,line");

            FunctionManager manager = currentProgram.getFunctionManager();
            FunctionIterator functions = manager.getFunctions(true);
            while (functions.hasNext() && !monitor.isCancelled()) {
                Function fn = functions.next();
                total++;
                String code = null;
                String status = "ok";
                try {
                    DecompileResults result = decompiler.decompileFunction(fn, 45, monitor);
                    if (result != null && result.decompileCompleted()
                            && result.getDecompiledFunction() != null) {
                        code = result.getDecompiledFunction().getC();
                        ok++;
                    } else {
                        status = "failed:" + (result == null ? "null-result" : result.getErrorMessage());
                        failed++;
                    }
                } catch (Exception e) {
                    status = "error:" + e.getClass().getSimpleName();
                    failed++;
                }

                String address = fn.getEntryPoint().toString();
                String name = fn.getName();
                String signature = fn.getSignature().toString().replace(',', ';');
                int startLine = lineNumber;
                String header = "// ===== " + name + " @ " + address + " =====";
                cw.println(header);
                lineNumber++;
                String sigLine = "// signature: " + fn.getSignature().toString();
                cw.println(sigLine);
                lineNumber++;
                if (code != null) {
                    cw.print(code);
                    if (code.endsWith("\n")) {
                        lineNumber += countLines(code);
                    } else {
                        cw.println();
                        lineNumber += countLines(code) + 1;
                    }
                } else {
                    cw.println("// DECOMPILATION FAILED: " + status);
                    lineNumber++;
                }
                cw.println();
                lineNumber++;
                iw.println(address + ","
                        + name.replace(',', ';') + ","
                        + signature + ","
                        + fn.getBody().getNumAddresses() + ","
                        + status.replace(',', ';') + ","
                        + startLine);
                if (total % 100 == 0) {
                    println("Decompiled " + total + " functions (" + ok + " ok, "
                            + failed + " failed)");
                }
            }
        } finally {
            decompiler.dispose();
        }
        println("DONE: total=" + total + " ok=" + ok + " failed=" + failed
                + " output=" + cFile.getAbsolutePath());
    }

    private static int countLines(String value) {
        int count = 0;
        for (int i = 0; i < value.length(); i++) {
            if (value.charAt(i) == '\n') {
                count++;
            }
        }
        return count;
    }
}
