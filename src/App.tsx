/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import JSZip from "jszip";
import { 
  Shield, 
  Lock, 
  Unlock, 
  Image as ImageIcon, 
  FileUp, 
  Download, 
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  Eye,
  EyeOff,
  Files
} from "lucide-react";
import { encryptData, decryptData } from "./lib/crypto";
import { hideDataInImage, extractDataFromImage } from "./lib/steganography";

type Mode = "hide" | "reveal";

export default function App() {
  const [mode, setMode] = useState<Mode>("hide");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [status, setStatus] = useState<{ type: "idle" | "loading" | "error" | "success"; message: string }>({
    type: "idle",
    message: "",
  });

  // State for "Hide" mode
  const [coverImage, setCoverImage] = useState<File | null>(null);
  const [secretFiles, setSecretFiles] = useState<File[]>([]);
  const [resultBlob, setResultBlob] = useState<Blob | null>(null);

  // State for "Reveal" mode
  const [stegoImage, setStegoImage] = useState<File | null>(null);
  const [extractedFile, setExtractedFile] = useState<{ blob: Blob; name: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const secretInputRef = useRef<HTMLInputElement>(null);

  const reset = () => {
    setCoverImage(null);
    setSecretFiles([]);
    setResultBlob(null);
    setStegoImage(null);
    setExtractedFile(null);
    setPassword("");
    setStatus({ type: "idle", message: "" });
  };

  const handleHide = async () => {
    if (!coverImage || secretFiles.length === 0 || !password) {
      setStatus({ type: "error", message: "Please select an image, file(s) and enter a password." });
      return;
    }

    try {
      setStatus({ type: "loading", message: "Compressing and encrypting..." });
      
      let finalData: Uint8Array;
      let finalName: string;

      if (secretFiles.length === 1) {
        // Single file
        finalData = new Uint8Array(await secretFiles[0].arrayBuffer());
        finalName = secretFiles[0].name;
      } else {
        // Multiple files or folder simulation -> Zip them
        setStatus({ type: "loading", message: "Zipping multiple files..." });
        const zip = new JSZip();
        for (const file of secretFiles) {
          zip.file(file.name, file);
        }
        const zipBlob = await zip.generateAsync({ type: "blob" });
        finalData = new Uint8Array(await zipBlob.arrayBuffer());
        finalName = "vault.zip";
      }

      const encrypted = await encryptData(finalData, password);
      
      const finalBlob = await hideDataInImage(coverImage, encrypted, finalName);
      
      setResultBlob(finalBlob);
      setStatus({ type: "success", message: "Data hidden successfully! Download your secure image below." });
    } catch (error: any) {
      setStatus({ type: "error", message: error.message || "An unexpected error occurred." });
    }
  };

  const handleReveal = async () => {
    if (!stegoImage || !password) {
      setStatus({ type: "error", message: "Please provide the image and password." });
      return;
    }

    try {
      setStatus({ type: "loading", message: "Scanning and decrypting..." });
      
      const { data, fileName } = await extractDataFromImage(stegoImage);
      const decrypted = await decryptData(data, password);
      
      setExtractedFile({
        blob: new Blob([decrypted]),
        name: fileName,
      });
      setStatus({ type: "success", message: "Secret extracted! You can now download it." });
    } catch (error: any) {
      setStatus({ type: "error", message: error.message || "Failed to extract data. Check password." });
    }
  };

  const downloadResult = () => {
    if (resultBlob) {
      const url = URL.createObjectURL(resultBlob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "secure_image.png";
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  const downloadExtracted = () => {
    if (extractedFile) {
      const url = URL.createObjectURL(extractedFile.blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = extractedFile.name;
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  return (
    <div className="min-h-screen bg-[#020617] flex flex-col items-center p-4 md:p-8">
      {/* Header */}
      <motion.div 
        initial={{ y: -20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="text-center mb-12"
      >
        <div className="flex justify-center mb-4">
          <div className="p-3 bg-slate-900 rounded-2xl border border-blue-500/20 shadow-2xl">
            <Shield className="w-10 h-10 text-blue-500" />
          </div>
        </div>
        <h1 className="text-4xl font-bold tracking-tight text-white mb-2 italic">KSB Crypt</h1>
        <p className="text-slate-400 max-w-md mx-auto">
          Professional-grade vault. Hides <strong>any</strong> file (TXT, ZIP, EXE, Folders) inside images.
          Protected by AES-256-GCM Encryption.
        </p>
      </motion.div>

      {/* Mode Switcher */}
      <div className="glass p-1 rounded-xl flex mb-8 w-full max-w-sm">
        <button
          onClick={() => { setMode("hide"); reset(); }}
          className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg transition-all ${
            mode === "hide" ? "bg-blue-600 text-white shadow-lg" : "text-slate-400 hover:text-white"
          }`}
        >
          <Lock className="w-4 h-4" />
          <span className="font-medium">Hide Data</span>
        </button>
        <button
          onClick={() => { setMode("reveal"); reset(); }}
          className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg transition-all ${
            mode === "reveal" ? "bg-slate-700 text-white shadow-lg" : "text-slate-400 hover:text-white"
          }`}
        >
          <Unlock className="w-4 h-4" />
          <span className="font-medium">Extract Data</span>
        </button>
      </div>

      {/* Main Form */}
      <div className="w-full max-w-2xl">
        <AnimatePresence mode="wait">
          {mode === "hide" ? (
            <motion.div
              key="hide"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              className="space-y-6"
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Cover Image Upload */}
                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-300 ml-1">Cover Image (for camouflage)</label>
                  <div 
                    onClick={() => fileInputRef.current?.click()}
                    className={`h-48 border-2 border-dashed rounded-2xl flex flex-col items-center justify-center cursor-pointer transition-all ${
                      coverImage ? "border-blue-500 bg-blue-500/10" : "border-slate-800 hover:border-slate-600 bg-slate-900/50"
                    }`}
                  >
                    {coverImage ? (
                      <div className="text-center p-4">
                        <ImageIcon className="w-8 h-8 text-blue-500 mx-auto mb-2" />
                        <p className="text-xs text-slate-300 font-mono truncate max-w-[150px]">{coverImage.name}</p>
                      </div>
                    ) : (
                      <div className="text-center p-4">
                        <FileUp className="w-8 h-8 text-slate-500 mx-auto mb-2" />
                        <p className="text-sm text-slate-400">Camouflage Image</p>
                      </div>
                    )}
                    <input 
                      type="file" 
                      accept="image/*" 
                      className="hidden" 
                      ref={fileInputRef}
                      onChange={(e) => setCoverImage(e.target.files?.[0] || null)}
                    />
                  </div>
                </div>

                {/* Secret File Upload */}
                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-300 ml-1">Secrets (TXT, EXE, ZIP, etc.)</label>
                  <div 
                    onClick={() => secretInputRef.current?.click()}
                    className={`h-48 border-2 border-dashed rounded-2xl flex flex-col items-center justify-center cursor-pointer transition-all ${
                    secretFiles.length > 0 ? "border-blue-500 bg-blue-500/10" : "border-slate-800 hover:border-slate-600 bg-slate-900/50"
                  }`}>
                    {secretFiles.length > 0 ? (
                      <div className="text-center p-4">
                        <Files className="w-8 h-8 text-blue-500 mx-auto mb-2" />
                        <p className="text-xs text-slate-300 font-mono">
                          {secretFiles.length} file{secretFiles.length > 1 ? 's' : ''} selected
                        </p>
                      </div>
                    ) : (
                      <div className="text-center p-4">
                        <FileUp className="w-8 h-8 text-slate-500 mx-auto mb-2" />
                        <p className="text-sm text-slate-400">Secret File(s)</p>
                      </div>
                    )}
                    <input 
                      type="file" 
                      multiple
                      className="hidden" 
                      ref={secretInputRef}
                      onChange={(e) => setSecretFiles(Array.from(e.target.files || []))}
                    />
                  </div>
                </div>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="reveal"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-4"
            >
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-300 ml-1">Target Image</label>
                <label className={`h-64 border-2 border-dashed rounded-2xl flex flex-col items-center justify-center cursor-pointer transition-all ${
                  stegoImage ? "border-blue-500 bg-blue-500/10" : "border-slate-800 hover:border-slate-600 bg-slate-900/50"
                }`}>
                  {stegoImage ? (
                    <div className="text-center p-4">
                      <ImageIcon className="w-12 h-12 text-blue-500 mx-auto mb-2" />
                      <p className="text-sm text-slate-300 font-mono">{stegoImage.name}</p>
                    </div>
                  ) : (
                    <div className="text-center p-4">
                      <FileUp className="w-12 h-12 text-slate-500 mx-auto mb-2" />
                      <p className="text-lg font-medium text-slate-300 italic mb-1">Pick the hidden image</p>
                      <p className="text-sm text-slate-500 text-center px-4">The image containing the hidden vault</p>
                    </div>
                  )}
                  <input 
                    type="file" 
                    accept="image/*" 
                    className="hidden" 
                    onChange={(e) => setStegoImage(e.target.files?.[0] || null)}
                  />
                </label>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Password & Action Area */}
        <div className="glass mt-8 p-6 rounded-2xl space-y-6">
          <div className="space-y-2">
            <label className="text-sm font-medium text-slate-400 ml-1">Unlock Key (Password)</label>
            <div className="relative group">
              <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500 group-focus-within:text-blue-500 transition-colors" />
              <input 
                type={showPassword ? "text" : "password"}
                placeholder="Required to encrypt/decrypt..."
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-slate-950/50 border border-slate-800 rounded-xl py-3.5 pl-12 pr-12 focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500 transition-all font-mono text-white"
              />
              <button 
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
              >
                {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>
          </div>

          <button
            onClick={mode === "hide" ? handleHide : handleReveal}
            disabled={status.type === "loading"}
            className="w-full py-4 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-800 disabled:text-slate-500 rounded-xl font-bold text-lg shadow-lg hover:shadow-blue-500/20 transition-all flex items-center justify-center gap-3 active:scale-[0.98]"
          >
            {status.type === "loading" ? (
              <>
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Working...
              </>
            ) : mode === "hide" ? (
              <>
                <Lock className="w-5 h-5" />
                Hide & Lock
              </>
            ) : (
              <>
                <Unlock className="w-5 h-5" />
                Unlock Secret
              </>
            )}
          </button>

          {/* Status Message */}
          <AnimatePresence>
            {status.type !== "idle" && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className={`p-4 rounded-xl border flex items-start gap-3 ${
                  status.type === "error" ? "bg-red-500/10 border-red-500/20 text-red-400" :
                  status.type === "success" ? "bg-blue-500/10 border-blue-500/20 text-blue-400" :
                  "bg-sky-500/10 border-sky-500/20 text-sky-400"
                }`}
              >
                {status.type === "error" ? <AlertCircle className="w-5 h-5 shrink-0" /> : <CheckCircle2 className="w-5 h-5 shrink-0" />}
                <p className="text-sm font-medium">{status.message}</p>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Download Buttons */}
          <AnimatePresence>
            {(resultBlob || extractedFile) && status.type === "success" && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="pt-2 border-t border-slate-800"
              >
                <div className="flex flex-col gap-3">
                  <p className="text-xs text-slate-500 font-medium px-1 uppercase tracking-widest">Digital Vault Access</p>
                  <button
                    onClick={resultBlob ? downloadResult : downloadExtracted}
                    className="flex items-center justify-between p-4 bg-slate-800/50 hover:bg-slate-800 border border-slate-700/50 rounded-xl transition-all group"
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-blue-500/20 rounded-lg">
                        <Download className="w-5 h-5 text-blue-500" />
                      </div>
                      <div className="text-left">
                        <p className="text-sm font-semibold text-white">
                          {resultBlob ? "Secure Stego-Image (PNG)" : extractedFile?.name}
                        </p>
                        <p className="text-[10px] text-slate-500 font-mono tracking-wider">
                          READY TO SAVE
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-5 h-5 text-slate-600 group-hover:text-white group-hover:translate-x-1 transition-all" />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <footer className="mt-auto pt-8 pb-4 text-slate-500 text-[10px] font-medium tracking-[0.2em] uppercase text-center space-y-1">
        <div>AES-256-GCM + PBKDF2 (100,000 Turns)</div>
        <div>Total Privacy • No Data Leaves Your Browser</div>
      </footer>
    </div>
  );
}

