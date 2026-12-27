export const TOOLS = [
  {
    id: "audio",
    href: "/",
    label: "Audio to Text",
    hint: "MP3, WAV, mic",
    cost: 2,
  },
  {
    id: "ocr",
    href: "/image-to-text",
    label: "Image to Text",
    hint: "PNG, JPG, paste",
    cost: 1,
  },
  {
    id: "video",
    href: "/prompt-to-video",
    label: "Prompt to Video",
    hint: "16:9, 9:16, 1:1",
    cost: 10,
  },
  {
    id: "captions",
    href: "/video-to-text",
    label: "Video to Text",
    hint: "MP4 or YouTube",
    cost: 3,
  },
] as const;

export type StudioTool = (typeof TOOLS)[number]["id"];
