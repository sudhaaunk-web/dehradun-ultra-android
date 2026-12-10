# Dehradun Ultra 50K for Android

This installable web app includes the existing training tracker, offline access after the first successful online load, and optional GitHub backup and restore. It uses no build step.

## Publish and install

Put these files at the root of a repository used only for the app. In GitHub **Settings → Pages**, select **Deploy from a branch**, then choose **main** and **/(root)**. A public repository supports Pages on GitHub Free. Eligible paid plans also support publishing from a private source repository. Check the published site's visibility before sharing the link.

Open the published HTTPS URL in Chrome on Android. Tap **Install app** if shown, or use Chrome’s menu to choose **Add to home screen → Install**. Open the app once online to prepare offline access.

## Store data on GitHub

Use a separate private personal repository, initialized with a README, for training data. In GitHub, create a fine-grained personal access token scoped to that repository, with **Contents: Read and write**. Enter the repository and token in **GitHub backup**. Select **Back up to GitHub** after logging your training or **Restore from GitHub** to transfer your backup to this device.

Backups are manual. The repository stores the log as JSON and Git history keeps earlier versions. Keep the repository private and limit access to people who may view your training and symptom notes. The app clears the token field when you close the dialog and never saves the token.

To bring over an existing tracker log, use **Export backup** on the original site, then **Import backup** in the Android app. The two sites have separate browser storage.
