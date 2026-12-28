import { execFile } from "node:child_process";
import path from "node:path";
import { AppError } from "@/lib/errors";
import { logUnexpectedError } from "@/lib/log-error";

/** Dosya temizse döner, değilse hata verir. */
export type MalwareScanner = (file: string) => Promise<void>;
type Command = { program: string; args: (file: string) => string[]; infectedCode: number };

/**
 * Kurulu antivirüs programını tek dosya için çalıştırır. Program kapalıysa, bulunamazsa veya süre aşılırsa dosya
 * kabul edilmez; taranmamış dosya temiz sayılmaz.
 */
export const createCommandScanner = ({ program, args, infectedCode }: Command): MalwareScanner => (file) => new Promise((resolve, reject) => {
  execFile(program, args(file), { timeout: 60_000, windowsHide: true }, (error) => {
    if (!error) return resolve();
    if (error.code === infectedCode) return reject(new AppError("FILE_REJECTED", "Dosyada zararlı içerik bulundu, kabul edilmedi."));
    logUnexpectedError("malware scan", { name: "ScanFailed", code: String(error.code ?? error.signal) });
    reject(new AppError("FILE_REJECTED", "Dosya şu an taranamıyor. Biraz sonra tekrar dene."));
  });
});

export function createMalwareScanner(kind: "off" | "defender" | "clamav"): MalwareScanner {
  if (kind === "defender") {
    return createCommandScanner({
      program: path.join(process.env.ProgramFiles ?? "C:\\Program Files", "Windows Defender", "MpCmdRun.exe"), infectedCode: 2,
      args: (file) => ["-Scan", "-ScanType", "3", "-File", file, "-DisableRemediation"],
    });
  }
  if (kind === "clamav") return createCommandScanner({ program: "clamdscan", args: (file) => ["--no-summary", "--fdpass", file], infectedCode: 1 });
  return async () => {};
}
