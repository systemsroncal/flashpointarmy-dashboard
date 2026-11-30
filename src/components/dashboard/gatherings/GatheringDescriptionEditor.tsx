"use client";

import {
  VIDEO_BLOCK_CLASS,
  VIDEO_BLOCK_CONTENT_STYLE,
  buildVideoBlockHtml,
  shortcodesToVideoBlocks,
  videoBlocksToShortcodes,
} from "@/lib/media/video-embed-blocks";
import { resolveVideoForPlyr } from "@/lib/media/resolve-plyr-video";
import { optimizeContentImage } from "@/lib/media/optimize-image-client";
import { Box, InputLabel, Typography } from "@mui/material";
import dynamic from "next/dynamic";
import { useMemo } from "react";

function EditorLoading() {
  return (
    <Box
      sx={{
        minHeight: 200,
        bgcolor: "action.hover",
        borderRadius: 1,
        border: 1,
        borderColor: "divider",
      }}
    />
  );
}

const Editor = dynamic(() => import("@tinymce/tinymce-react").then((m) => m.Editor), {
  ssr: false,
  loading: () => <EditorLoading />,
});

const TINYMCE_BASE = "/tinymce";

/** Color emoji need an explicit fallback on Windows / Linux / Android. */
const EMOJI_FONTS =
  '"Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji", "Android Emoji"';
const BODY_FONTS = `var(--font-barlow, Barlow, Helvetica, Arial, sans-serif), ${EMOJI_FONTS}`;

/** Self-hosted emoji database; explicit so it resolves under any base path. */
const EMOJI_CONFIG = {
  emoticons_database_url: `${TINYMCE_BASE}/plugins/emoticons/js/emojis.js`,
} as const;

type Props = {
  value: string;
  onChange: (html: string) => void;
  disabled?: boolean;
  /** Field label above the editor (default: Description). */
  label?: string;
  /** TinyMCE helper line under the editor (default: true). */
  showHelper?: boolean;
  /** Shorter toolbar and height (e.g. quiz fields). Omits the “source code” button from the toolbar. */
  compact?: boolean;
  /** Truth Social–style: no formatting bar; placeholder + autoresize only. */
  variant?: "default" | "social";
  /** Chrome for `variant="social"`. */
  socialSurface?: "dark" | "light";
  /** Called when TinyMCE initializes (social footer: emoji / video insert). */
  onEditorInit?: (editor: {
    execCommand: (cmd: string) => void;
    insertContent: (html: string) => void;
  }) => void;
  /** Helper line under the editor when `showHelper` is true (replaces the default English hint). */
  helperText?: string;
  /** Adds a “Video” toolbar control that inserts a Plyr-ready embed block (YouTube, Vimeo, MP4, etc.). */
  videoEmbedButton?: boolean;
  /** Shows video shortcodes as a non-editable poster block instead of raw `[fpa_video]` text. */
  videoBlockPreview?: boolean;
  /** Called with the current URL when the author clicks a poster block (block stays selected). */
  onVideoBlockClick?: (url: string) => void;
  /**
   * When set, enables TinyMCE Image (upload to this endpoint or paste an HTTPS URL).
   * Endpoint must accept multipart `file` and return `{ location: string }`.
   */
  imageUploadEndpoint?: string;
  /** Dark chrome + white text in the editing surface (course editor). */
  darkSurface?: boolean;
  /** When the user pastes a bare https URL (social composer). */
  onPasteUrl?: (url: string) => void;
};

export function GatheringDescriptionEditor({
  value,
  onChange,
  disabled,
  label = "Description",
  showHelper = true,
  compact = false,
  variant = "default",
  socialSurface = "dark",
  onEditorInit,
  helperText,
  videoEmbedButton = false,
  videoBlockPreview = false,
  onVideoBlockClick,
  imageUploadEndpoint,
  darkSurface = false,
  onPasteUrl,
}: Props) {
  const isSocial = variant === "social";
  const socialDark = socialSurface === "dark";
  const init = useMemo(() => {
    const lightBodyStyle = `body { font-family: ${BODY_FONTS}; font-size: 14px; line-height: 1.45; margin: 6px; } p { margin: 0 0 0.5em 0; } p:last-child { margin-bottom: 0; }`;
    const darkBodyStyle = `body { font-family: ${BODY_FONTS}; font-size: 14px; line-height: 1.45; margin: 8px; background-color: #121212; color: #f5f5f5; } p { margin: 0 0 0.5em 0; color: #f5f5f5; } p:last-child { margin-bottom: 0; } a { color: #f5d547; }`;
    const darkChrome = darkSurface
      ? { skin: "oxide-dark" as const, content_css: "dark" as const, content_style: darkBodyStyle }
      : {};
    const videoToolbar = videoEmbedButton ? " | fplyrvideo" : "";
    const imageToolbar = imageUploadEndpoint ? " | image" : "";
    const videoSchema =
      videoEmbedButton || videoBlockPreview
        ? {
            extended_valid_elements:
              "div[class|style|id|contenteditable|data-video-url|data-mce-bogus]",
            verify_html: false,
            code_dialog_width: 900,
            code_dialog_height: 560,
          }
        : {};
    const imageUploadConfig = imageUploadEndpoint
      ? {
          images_upload_handler: async (blobInfo: { blob: () => Blob; filename: () => string }) => {
            const blob = blobInfo.blob();
            const raw = new File([blob], blobInfo.filename(), {
              type: blob.type || "image/jpeg",
            });
            const prepared = await optimizeContentImage(raw);
            const fd = new FormData();
            fd.append("file", prepared, prepared.name);
            const res = await fetch(imageUploadEndpoint, { method: "POST", body: fd });
            const data = (await res.json().catch(() => ({}))) as { location?: string; error?: string };
            if (!res.ok || !data.location) {
              throw new Error(data.error || "Image upload failed.");
            }
            return data.location;
          },
          automatic_uploads: true,
          images_file_types: "jpeg,jpg,png,gif,webp",
          file_picker_types: "image",
        }
      : {};

    type TinyEditor = {
      insertContent: (html: string) => void;
      ui: { registry: { addButton: (id: string, spec: { text: string; tooltip: string; onAction: () => void }) => void } };
      execCommand: (cmd: string) => void;
      getBody: () => HTMLElement;
      getDoc?: () => Document;
      dom: { select: (selector: string, scope?: HTMLElement) => HTMLElement[] };
      selection?: { select: (node: Node) => void };
      on: (event: string, cb: (...args: unknown[]) => void) => void;
      notificationManager?: {
        open: (spec: {
          text: string;
          type?: "error" | "info" | "success" | "warning";
          timeout?: number;
        }) => unknown;
      };
    };

    function needsRemoteImport(src: string): boolean {
      const s = (src || "").trim();
      if (!s || s.startsWith("data:") || s.startsWith("blob:")) return false;
      if (s.startsWith("/uploads/")) return false;
      try {
        const u = new URL(s, typeof window !== "undefined" ? window.location.origin : "https://local.invalid");
        if (u.protocol !== "http:" && u.protocol !== "https:") return false;
        if (typeof window !== "undefined" && u.origin === window.location.origin && u.pathname.startsWith("/uploads/")) {
          return false;
        }
        return true;
      } catch {
        return false;
      }
    }

    async function importRemoteImageSrc(src: string): Promise<string | null> {
      if (!imageUploadEndpoint) return null;
      const res = await fetch(imageUploadEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: src }),
      });
      const data = (await res.json().catch(() => ({}))) as { location?: string; error?: string };
      if (!res.ok || !data.location) {
        throw new Error(data.error || "Could not import image.");
      }
      return data.location;
    }

    function scheduleImportExternalImages(ed: TinyEditor) {
      if (!imageUploadEndpoint) return;
      window.setTimeout(() => {
        void (async () => {
          const imgs = ed.dom.select("img", ed.getBody()) as HTMLImageElement[];
          for (const img of imgs) {
            const src = img.getAttribute("src") || "";
            if (!needsRemoteImport(src)) continue;
            if (img.getAttribute("data-fpa-importing") === "1") continue;
            img.setAttribute("data-fpa-importing", "1");
            try {
              const location = await importRemoteImageSrc(src);
              if (location) {
                img.setAttribute("src", location);
                img.removeAttribute("data-mce-src");
              }
            } catch (err) {
              ed.notificationManager?.open({
                text: err instanceof Error ? err.message : "Could not import pasted image.",
                type: "warning",
                timeout: 5000,
              });
            } finally {
              img.removeAttribute("data-fpa-importing");
            }
          }
        })();
      }, 0);
    }

    const registerEditorExtras = (raw: unknown) => {
      const ed = raw as TinyEditor;
      onEditorInit?.(ed);
      if (videoBlockPreview) {
        ed.on("BeforeSetContent", (...args: unknown[]) => {
          const e = args[0] as { content?: string } | undefined;
          if (e && typeof e.content === "string") {
            e.content = shortcodesToVideoBlocks(e.content);
          }
        });
        ed.on("GetContent", (...args: unknown[]) => {
          const e = args[0] as { content?: string; format?: string } | undefined;
          if (e && e.format !== "text" && typeof e.content === "string") {
            e.content = videoBlocksToShortcodes(e.content);
          }
        });
        ed.on("click", (...args: unknown[]) => {
          const e = args[0] as { target?: EventTarget | null } | undefined;
          const target = e?.target as HTMLElement | null | undefined;
          const block = target?.closest?.(`.${VIDEO_BLOCK_CLASS}`) as HTMLElement | null;
          if (!block) return;
          ed.selection?.select(block);
          onVideoBlockClick?.(block.getAttribute("data-video-url") ?? "");
        });
      }
      if (videoEmbedButton) {
        ed.ui.registry.addButton("fplyrvideo", {
          text: "Video",
          tooltip: "Insert [fpa_video]…[/fpa_video] shortcode (Plyr: YouTube, Vimeo, MP4…)",
          onAction: () => {
            const promptRaw =
              typeof window !== "undefined" ? window.prompt("Paste video URL (YouTube, Vimeo, or direct MP4):") : null;
            if (!promptRaw?.trim()) return;
            const safe = promptRaw.trim().replace(/\]/g, "%5D");
            ed.insertContent(`<p>[fpa_video]${safe}[/fpa_video]</p><p><br></p>`);
          },
        });
      }
      ed.on("init", () => {
        const doc = ed.getDoc?.();
        if (!doc) return;
        doc.addEventListener(
          "keydown",
          (event) => {
            const keyEvent = event as KeyboardEvent;
            if (!(keyEvent.ctrlKey || keyEvent.metaKey)) return;
            const key = keyEvent.key.toLowerCase();
            if (key === "a" || key === "c" || key === "x" || key === "v" || key === "z" || key === "y") {
              keyEvent.stopPropagation();
            }
          },
          true
        );
      });
      if (onPasteUrl || videoBlockPreview) {
        ed.on("PastePostProcess", (...args: unknown[]) => {
          const e = args[0] as { node?: HTMLElement } | undefined;
          const node = e?.node;
          if (!node) return;
          const plain = (node.textContent || "").replace(/\s+/g, " ").trim();
          if (!/^https?:\/\/\S+$/i.test(plain)) return;
          const url = plain.replace(/[.,;:!?)]+$/g, "");
          if (videoBlockPreview && resolveVideoForPlyr(url).kind === "youtube") {
            node.innerHTML = buildVideoBlockHtml(url);
            return;
          }
          onPasteUrl?.(url);
        });
      }
      if (imageUploadEndpoint) {
        ed.on("init", () => scheduleImportExternalImages(ed));
        ed.on("PastePostProcess", () => scheduleImportExternalImages(ed));
        ed.on("ExecCommand", (...args: unknown[]) => {
          const e = args[0] as { command?: string } | undefined;
          const cmd = e?.command || "";
          if (cmd === "mceUpdateImage" || cmd === "mceInsertContent" || cmd === "InsertImage") {
            scheduleImportExternalImages(ed);
          }
        });
        ed.on("SetContent", (...args: unknown[]) => {
          const e = args[0] as { initial?: boolean; paste?: boolean } | undefined;
          if (e?.initial) return;
          scheduleImportExternalImages(ed);
        });
      }
    };
    if (isSocial) {
      const socialBodyStyle = socialDark
        ? `body { font-family: ${BODY_FONTS}; font-size: 15px; line-height: 1.5; margin: 0; padding: 10px 12px; background: transparent; color: #e7e9ea; user-select: text; -webkit-user-select: text; } p { margin: 0 0 0.5em 0; color: #e7e9ea; }`
        : `body { font-family: ${BODY_FONTS}; font-size: 15px; line-height: 1.5; margin: 0; padding: 10px 12px; background: transparent; color: #0d0d0d; user-select: text; -webkit-user-select: text; } p { margin: 0 0 0.5em 0; }`;
      const socialChrome = socialDark
        ? { skin: "oxide-dark" as const, content_css: "dark" as const }
        : {};
      const socialContentStyle = videoBlockPreview
        ? `${socialBodyStyle}\n${VIDEO_BLOCK_CONTENT_STYLE}`
        : socialBodyStyle;
      return {
        height: 96,
        base_url: TINYMCE_BASE,
        suffix: ".min",
        menubar: false,
        branding: false,
        promotion: false,
        statusbar: false,
        toolbar: false,
        contextmenu: false as const,
        plugins: ["autoresize", "emoticons", "lists", "link"].join(" "),
        placeholder: "Share your thoughts...",
        autoresize_bottom_margin: 4,
        autoresize_max_height: 360,
        min_height: 72,
        paste_data_images: false,
        relative_urls: false,
        convert_urls: true,
        content_style: socialContentStyle,
        setup: registerEditorExtras,
        ...EMOJI_CONFIG,
        ...videoSchema,
        ...(onPasteUrl || videoBlockPreview
          ? {
              extended_valid_elements: [
                videoBlockPreview || videoEmbedButton
                  ? "div[class|style|id|contenteditable|data-video-url|data-mce-bogus]"
                  : "",
                onPasteUrl ? "aside[class|data-link-url|data-mce-block|contenteditable]" : "",
              ]
                .filter(Boolean)
                .join(","),
            }
          : {}),
        ...socialChrome,
      };
    }
    if (compact) {
      return {
        height: 140,
        base_url: TINYMCE_BASE,
        suffix: ".min",
        menubar: false,
        branding: false,
        promotion: false,
        statusbar: false,
        plugins: ["lists", "link", "autoresize", ...(imageUploadEndpoint ? ["image"] : [])].join(" "),
        toolbar: `undo redo | bold italic underline | bullist numlist | link${imageToolbar} | removeformat${videoToolbar}`,
        autoresize_bottom_margin: 8,
        autoresize_max_height: 280,
        min_height: 88,
        paste_data_images: Boolean(imageUploadEndpoint),
        relative_urls: false,
        convert_urls: true,
        content_style: lightBodyStyle,
        setup: registerEditorExtras,
        ...videoSchema,
        ...imageUploadConfig,
        ...darkChrome,
      };
    }
    return {
      height: 440,
      base_url: TINYMCE_BASE,
      suffix: ".min",
      menubar: false,
      branding: false,
      promotion: false,
      plugins: [
        "advlist",
        "autolink",
        "lists",
        "link",
        "charmap",
        "anchor",
        "searchreplace",
        "visualblocks",
        "code",
        "fullscreen",
        "insertdatetime",
        "table",
        "help",
        "wordcount",
        "autoresize",
        ...(imageUploadEndpoint ? ["image"] : []),
      ].join(" "),
      toolbar:
        `undo redo | blocks | bold italic underline strikethrough | alignleft aligncenter alignright | bullist numlist outdent indent | link table${imageToolbar} | removeformat | code${videoToolbar}`,
      autoresize_bottom_margin: 16,
      min_height: 320,
      paste_data_images: Boolean(imageUploadEndpoint),
      relative_urls: false,
      convert_urls: true,
      content_style: darkSurface
        ? 'body { font-family: var(--font-barlow, Barlow, Helvetica, Arial, sans-serif); font-size: 14px; line-height: 1.5; background-color: #121212; color: #f5f5f5; } p { color: #f5f5f5; }'
        : 'body { font-family: var(--font-barlow, Barlow, Helvetica, Arial, sans-serif); font-size: 14px; line-height: 1.5; }',
      setup: registerEditorExtras,
      ...videoSchema,
      ...imageUploadConfig,
      ...darkChrome,
    };
  }, [
    compact,
    videoEmbedButton,
    videoBlockPreview,
    onVideoBlockClick,
    imageUploadEndpoint,
    darkSurface,
    isSocial,
    socialDark,
    onEditorInit,
    onPasteUrl,
  ]);

  const defaultHelper =
    "Self-hosted TinyMCE (GPL). HTML is saved to the database. For images, use the Image button (upload or HTTPS URL).";

  return (
    <Box sx={{ mb: isSocial ? 0 : compact ? 1.25 : 2 }}>
      {label ? (
        <InputLabel
          shrink
          sx={{
            mb: 0.75,
            position: "relative",
            transform: "none",
            color: darkSurface || (isSocial && socialDark) ? "text.secondary" : "rgba(0,0,0,0.75)",
          }}
        >
          {label}
        </InputLabel>
      ) : null}
      <Box
        sx={
          isSocial
            ? {
                border: "2px solid rgba(0, 108, 231, 0.22)",
                borderRadius: "10px",
                pl: 0,
                overflow: "hidden",
                bgcolor: socialDark ? "transparent" : "#fff",
                "&:focus-within": {
                  borderColor: "#006ce7",
                },
                "& .tox-tinymce": {
                  border: "none !important",
                  boxShadow: "none !important",
                  outline: "none !important",
                  bgcolor: "transparent !important",
                },
                "& .tox .tox-editor-container": { bgcolor: "transparent !important" },
                "& .tox .tox-edit-area": {
                  bgcolor: "transparent !important",
                  outline: "none !important",
                  paddingLeft: "7px",
                },
                "& .tox .tox-edit-area::before, & .tox.tox-edit-focus .tox-edit-area::before": {
                  display: "none !important",
                  border: "none !important",
                  opacity: "0 !important",
                },
                "& .tox .tox-edit-area iframe, & .tox .tox-edit-area__iframe": {
                  outline: "none",
                  border: "none",
                },
                "& .tox-tinymce:focus-within, & .tox .tox-edit-area:focus-within": {
                  outline: "none",
                },
                "& .tox .tox-editor-header": { display: "none !important" },
                "& .tox .tox-statusbar": { display: "none !important" },
              }
            : darkSurface
                ? {
                    borderRadius: 1,
                    overflow: "hidden",
                    border: "1px solid rgba(255, 215, 0, 0.28)",
                    bgcolor: "rgba(0,0,0,0.55)",
                    "& .tox-tinymce": { border: "none !important" },
                    "& .tox .tox-editor-header": {
                      background: "rgba(0,0,0,0.65) !important",
                      borderBottom: "1px solid rgba(255,215,0,0.2) !important",
                    },
                    "& .tox .tox-toolbar__primary": {
                      background: "transparent !important",
                    },
                    "& .tox .tox-statusbar": {
                      background: "rgba(0,0,0,0.5) !important",
                      borderTop: "1px solid rgba(255,215,0,0.15) !important",
                    },
                  }
                : undefined
        }
      >
        <Editor
          tinymceScriptSrc={`${TINYMCE_BASE}/tinymce.min.js`}
          licenseKey="gpl"
          value={value}
          onEditorChange={onChange}
          disabled={disabled ?? false}
          init={init}
        />
      </Box>
      {showHelper ? (
        <Typography variant="caption" color="text.secondary" sx={{ mt: 0.75, display: "block" }}>
          {helperText ?? defaultHelper}
        </Typography>
      ) : null}
    </Box>
  );
}
