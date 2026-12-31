import { initMediaPicker, openMediaPicker } from "./media-picker.js";

export function addImageUploadToQuill(quill, app) {
  if (app) initMediaPicker(app);

  quill.getModule("toolbar").addHandler("image", () => {
    const savedRange = quill.getSelection(true) || { index: quill.getLength(), length: 0 };
    if (app) initMediaPicker(app);
    openMediaPicker((url) => {
      if (!url) return;
      insertImage(quill, url, savedRange);
    }, { initialTab: "library" });
  });
}

function insertImage(quill, url, savedRange) {
  const index = typeof savedRange?.index === "number" ? savedRange.index : quill.getLength();
  quill.insertEmbed(index, "image", url, "user");
  setTimeout(() => {
    quill.root.querySelectorAll("img").forEach((img) => {
      img.style.maxWidth = "480px";
      img.style.width = "100%";
      img.style.height = "auto";
      img.style.borderRadius = "10px";
      img.style.display = "block";
      img.style.margin = ".75rem auto";
    });
  }, 50);
  quill.setSelection(index + 1, 0, "silent");
}
