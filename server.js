const express = require("express");
const fs = require("fs");
const path = require("path");
const os = require("os");
const multer = require("multer");
const { analyzeRuns } = require("./analyzeRuns");

const app = express();
const PORT = 3000;

app.use(express.static("public"));
app.use(express.json());

const upload = multer({ storage: multer.memoryStorage() });

const defaultRunsFolderPath = path.join(
  os.homedir(),
  "Library",
  "Application Support",
  "Steam",
  "userdata",
  "301679516",
  "2868840",
  "remote",
  "profile1",
  "saves",
  "history",
);

function validateRunsFolderPath(folderPath) {
  if (!folderPath || typeof folderPath !== "string") {
    return { ok: false, error: "missing_runs_folder_path" };
  }

  if (!fs.existsSync(folderPath)) {
    return { ok: false, error: "runs_folder_does_not_exist" };
  }

  let stats;
  try {
    stats = fs.statSync(folderPath);
  } catch (error) {
    return { ok: false, error: "failed_to_stat_runs_folder" };
  }

  if (!stats.isDirectory()) {
    return { ok: false, error: "runs_folder_is_not_a_directory" };
  }

  return { ok: true };
}

app.post("/analyze", upload.array("runFiles"), (req, res) => {
  const uploadedFiles = Array.isArray(req.files) ? req.files : [];

  if (uploadedFiles.length > 0) {
    const parsedRuns = uploadedFiles
      .filter((file) => file.originalname.toLowerCase().endsWith(".run"))
      .map((file) => {
        try {
          const rawFileContents = file.buffer.toString("utf8");
          const runData = JSON.parse(rawFileContents);

          return {
            fileName: file.originalname,
            parseSucceeded: true,
            runData,
          };
        } catch (error) {
          return {
            fileName: file.originalname,
            parseSucceeded: false,
            parseErrorMessage: error.message,
            runData: null,
          };
        }
      });

    const analysisResult = analyzeRuns(parsedRuns);

    return res.json({
      inputMode: "uploaded_files",
      uploadedFileCount: uploadedFiles.length,
      ...analysisResult,
    });
  }

  const runsFolderPath = req.body.runsFolderPath || defaultRunsFolderPath;

  const validation = validateRunsFolderPath(runsFolderPath);
  if (!validation.ok) {
    return res.status(400).json({ error: validation.error, runsFolderPath });
  }

  fs.readdir(runsFolderPath, (err, files) => {
    if (err) {
      console.error("readdir failed:", err);
      return res.status(500).json({ error: "failed_to_read_runs_folder" });
    }

    const parsedRuns = files
      .filter((fileName) => fileName.toLowerCase().endsWith(".run"))
      .map((fileName) => {
        try {
          const fullFilePath = path.join(runsFolderPath, fileName);
          const rawFileContents = fs.readFileSync(fullFilePath, "utf8");
          const runData = JSON.parse(rawFileContents);

          return {
            fileName,
            parseSucceeded: true,
            runData,
          };
        } catch (error) {
          return {
            fileName,
            parseSucceeded: false,
            parseErrorMessage: error.message,
            runData: null,
          };
        }
      });

    const analysisResult = analyzeRuns(parsedRuns);

    res.json({
      inputMode: "default_folder",
      runsFolderPath,
      ...analysisResult,
    });
  });
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
  console.log("Default run files path:", defaultRunsFolderPath);
});
