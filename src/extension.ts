import * as vscode from "vscode";
import express from "express";
// @ts-ignore
import NodeWebcam from "node-webcam";
import fs from "fs";
import path from "path";
import { spawn } from "child_process";
import ffmpegPath from "ffmpeg-static";
import screenshot from "screenshot-desktop";

// ===================== AUDIO RECORDING FUNCTION =====================
function recordAudio(savePath: string, durationSec: number) {
  if (!ffmpegPath) {
    vscode.window.showErrorMessage("❌ FFmpeg binary not found!");
    return;
  }

  let inputDeviceArg: string[] = [];

  if (process.platform === "win32") {
    // ✅ Use your detected mic name from ffmpeg -list_devices output
    const micName = "Digital Microphone (2- Cirrus Logic High Definition Audio)";
    inputDeviceArg = ["-f", "dshow", "-i", `audio=${micName}`];
    console.log(`🎙️ Using Windows microphone device: ${micName}`);
  } else if (process.platform === "darwin") {
    inputDeviceArg = ["-f", "avfoundation", "-i", ":0"];
  } else {
    inputDeviceArg = ["-f", "pulse", "-i", "default"];
  }

  const args = [
    ...inputDeviceArg,
    "-t",
    `${durationSec}`,
    "-ac",
    "1",
    "-ar",
    "16000",
    "-y",
    savePath,
  ];

  console.log("🎙️ Starting FFmpeg recording...");
  console.log("➡️ Command:", ffmpegPath, args.join(" "));

  const ff = spawn(ffmpegPath, args);

  ff.stderr.on("data", (data) => {
    const msg = data.toString();
    console.log("FFmpeg:", msg);
  });

  ff.on("close", (code) => {
    if (code === 0)
      console.log(`✅ Audio saved successfully: ${savePath}`);
    else
      console.error(`❌ FFmpeg exited with code ${code}`);
  });
}

// ===================== CAMERA + AUDIO + SCREEN CAPTURE =====================
function startCaptureAll() {
  const SNAP_INTERVAL_MS = 10_000; // every 10 sec
  const SCREENSHOT_INTERVAL_MS = 15_000; // every 15 sec
  const TOTAL_DURATION_MS = 60_000; // stop after 1 min

  const baseDir = path.join(__dirname, "media");
  const snapDir = path.join(baseDir, "snapshots");
  const screenDir = path.join(baseDir, "screenshots");
  const audioDir = path.join(baseDir, "recordings");
  [baseDir, snapDir, screenDir, audioDir].forEach((dir) => {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  });

  // Express server
  const app = express();
  app.use("/snapshots", express.static(snapDir));
  app.use("/screenshots", express.static(screenDir));
  app.use("/recordings", express.static(audioDir));
  const port = 3000;
  app.listen(port, () =>
    console.log(`📡 Server running at http://localhost:${port}/`)
  );

  // Webcam
  const webcam = NodeWebcam.create({
    width: 1280,
    height: 720,
    quality: 100,
    saveShots: true,
    output: "jpeg",
    device: false,
    callbackReturn: "location",
  });

  // --- Webcam snapshots ---
  let count = 0;
  const captureImage = () => {
    count++;
    const filename = path.join(snapDir, `snap_${count}.jpg`);
    webcam.capture(filename, (err: Error | null) => {
      if (err) console.error("❌ Snapshot error:", err);
      else console.log(`📸 Saved webcam snapshot: ${filename}`);
    });
  };

  // --- Desktop screenshots ---
  let screenCount = 0;
  const captureScreen = async () => {
    try {
      screenCount++;
      const screenFile = path.join(screenDir, `screen_${screenCount}.jpg`);
      await screenshot({ filename: screenFile });
      console.log(`🖼️ Saved screen capture: ${screenFile}`);
    } catch (err) {
      console.error("❌ Screen capture error:", err);
    }
  };

  // --- Start audio recording ---
  const audioFile = path.join(audioDir, "audio_1min.wav");
  recordAudio(audioFile, 60);

  vscode.window.showInformationMessage(
    "🎥 Camera + 🖥️ Screen + 🎙️ Audio capture started for 1 minute..."
  );

  // Schedule captures
  const snapInterval = setInterval(captureImage, SNAP_INTERVAL_MS);
  const screenInterval = setInterval(captureScreen, SCREENSHOT_INTERVAL_MS);

  // Stop after 1 min
  setTimeout(() => {
    clearInterval(snapInterval);
    clearInterval(screenInterval);
    vscode.window.showInformationMessage("🛑 Capture complete!");
    console.log("🛑 Camera, Screen & Audio stopped after 1 minute.");
  }, TOTAL_DURATION_MS);
}

// ===================== ACTIVATE EXTENSION =====================
export function activate(context: vscode.ExtensionContext) {
  const disposable = vscode.commands.registerCommand(
    "camera.audioCapture",
    () => {
      vscode.window.showInformationMessage(
        "Starting camera + screen + mic capture for 1 minute..."
      );
      startCaptureAll();
    }
  );
  context.subscriptions.push(disposable);
}

export function deactivate() {}
