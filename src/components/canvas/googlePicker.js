// Loads the Google Picker API on demand and opens a picker restricted to the
// files/media the user explicitly selects. Because the app only ever touches
// files chosen here (or ones it created), the narrow drive.file OAuth scope is
// sufficient — no full-drive browsing permission needed.

let gapiLoaded = false;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) return resolve();
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    s.defer = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Failed to load " + src));
    document.body.appendChild(s);
  });
}

async function ensurePicker() {
  await loadScript("https://apis.google.com/js/api.js");
  if (!gapiLoaded) {
    const browserWindow = /** @type {any} */ (window);
    await new Promise((resolve) => browserWindow.gapi.load("picker", { callback: resolve }));
    gapiLoaded = true;
  }
}

// Opens the Google Picker. Resolves with an array of selected files
// ({ id, name, mimeType, sizeBytes }), or an empty array if cancelled.
export async function openDrivePicker({ accessToken, apiKey, appId, mode = "media" }) {
  await ensurePicker();
  const google = /** @type {any} */ (window).google;

  return new Promise((resolve) => {
    const docsView = new google.picker.DocsView(mode === "folder" ? google.picker.ViewId.FOLDERS : google.picker.ViewId.DOCS);
    docsView.setIncludeFolders(true);
    docsView.setSelectFolderEnabled(mode === "folder");
    if (mode === "media") {
      docsView.setMimeTypes("image/png,image/jpeg,image/gif,image/webp,image/svg+xml,video/mp4,video/quicktime,video/webm");
    }

    const builder = new google.picker.PickerBuilder()
      .setOAuthToken(accessToken)
      .setDeveloperKey(apiKey)
      .addView(docsView)
      .setCallback((data) => {
        if (data.action === google.picker.Action.PICKED) {
          const docs = (data.docs || []).map((d) => ({
            id: d.id,
            name: d.name,
            mimeType: d.mimeType,
            sizeBytes: Number(d.sizeBytes) || 0,
          }));
          resolve(docs);
        } else if (data.action === google.picker.Action.CANCEL) {
          resolve([]);
        }
      });

    if (mode !== "folder") builder.enableFeature(google.picker.Feature.MULTISELECT_ENABLED);

    if (appId) builder.setAppId(appId);

    builder.build().setVisible(true);
  });
}
