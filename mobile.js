"use strict";
const installButton = document.getElementById("install");
let installPrompt;
window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  installPrompt = event;
  installButton.hidden = false;
});
installButton.onclick = async () => {
  installButton.hidden = true;
  if (installPrompt) await installPrompt.prompt();
  installPrompt = null;
};
window.addEventListener("appinstalled", () => { installButton.hidden = true; });
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => {
    console.warn("Offline app setup failed.");
  });
}

const githubDialog = document.getElementById("githubDialog");
const githubForm = document.getElementById("githubForm");
const githubStatus = document.getElementById("githubStatus");
const repoField = githubForm.elements.repo;
const tokenField = githubForm.elements.token;
const backupFilename = "dehradun-training-backup.json";

document.getElementById("githubBackup").onclick = () => {
  repoField.value = localStorage.getItem("dehradun-backup-repo") || "";
  githubStatus.textContent = "";
  githubDialog.showModal();
};
document.getElementById("closeGitHub").onclick = () => githubDialog.close();
githubDialog.addEventListener("close", () => { tokenField.value = ""; });

function encodeBackup(value) {
  const bytes = new TextEncoder().encode(JSON.stringify(value,null,2));
  if (bytes.length > 900000) throw new Error("Backup exceeds the GitHub backup size limit. Use Export backup.");
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
function decodeBackup(content) {
  const bytes = Uint8Array.from(atob(content), character => character.charCodeAt(0));
  return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
}

githubForm.onsubmit = async event => {
  event.preventDefault();
  const repo = repoField.value.trim();
  const token = tokenField.value.trim();
  if (!/^[a-z\d-]+\/[a-z\d_.-]+$/i.test(repo)) return;
  const repoPath = repo.split("/").map(encodeURIComponent).join("/");
  const base = "https://api.github.com/repos/" + repoPath;
  const action = event.submitter.value;
  const controls = [...githubForm.querySelectorAll("button")];
  controls.forEach(button => { button.disabled = true; });
  const preventClose = closeEvent => closeEvent.preventDefault();
  githubDialog.addEventListener("cancel",preventClose);
  githubStatus.textContent = "Checking repository access…";
  const headers = {
    Accept:"application/vnd.github+json",
    Authorization:"Bearer " + token,
    "X-GitHub-Api-Version":"2022-11-28"
  };
  const request = (path,options) => fetch(base+path,{headers,cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000),...options});
  try {
    const metadata = await request("");
    if (!metadata.ok) throw new Error("GitHub denied repository access. Check the repository name and token permissions.");
    const repository = await metadata.json();
    if (repository.visibility !== "private") throw new Error("Choose a private repository for your training data.");
    const endpoint = "/contents/" + backupFilename;
    const stored = await request(endpoint);
    if (!stored.ok && stored.status !== 404) throw new Error("Could not read the backup. Check Contents access.");
    const remote = stored.ok ? await stored.json() : null;
    if (action === "restore") {
      if (!remote) throw new Error("This repository has no training backup yet.");
      const restored = decodeBackup(remote.content);
      if (!validBackup(restored)) throw new Error("The GitHub file is not a valid tracker backup.");
      if (!confirm("Replace this device’s training data with the GitHub backup?")) {
        githubStatus.textContent = "Restore canceled.";
        return;
      }
      data = restored;
      save();
      githubStatus.textContent = "Training data restored from GitHub.";
    } else {
      const message = remote ? "Replace the latest backup in this private GitHub repository with this device’s current log?" : "Save this device’s training log and notes to this private GitHub repository?";
      if (!confirm(message)) {
        githubStatus.textContent = "Backup canceled.";
        return;
      }
      const response = await request(endpoint,{
        method:"PUT", headers:{...headers,"Content-Type":"application/json"},
        body:JSON.stringify({message:"Back up training log",content:encodeBackup(data),...(remote?{sha:remote.sha}:{})})
      });
      if (response.status === 409 || response.status === 422) throw new Error("GitHub rejected the update. Check that the repository has an initial commit and try again if the backup changed.");
      if (!response.ok) throw new Error("GitHub could not save the backup. Check that the token has Contents write access.");
      githubStatus.textContent = "Backup saved to GitHub.";
    }
    localStorage.setItem("dehradun-backup-repo",repo);
  } catch (error) {
    githubStatus.textContent = error instanceof TypeError || error.name === "TimeoutError"
      ? "Could not reach GitHub. Your device still has its current training log."
      : error.message;
  } finally {
    controls.forEach(button => { button.disabled = false; });
    githubDialog.removeEventListener("cancel",preventClose);
  }
};
