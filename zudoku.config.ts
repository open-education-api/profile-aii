/**
 * Documentation site for the AII profile of the OEAPI.
 *
 * - Guide pages:    docs/**\/*.mdx
 * - API Reference:  build/profile-aii.zudoku.json (made by `npm run build:spec`)
 *
 * The theme is taken from the main OEAPI site (base/oeapi/zudoku.config.mjs),
 * so the profile looks like oeapi.eu and picks up its fixes when the submodule moves.
 */

import type { ZudokuConfig } from "zudoku";
import rehypeRaw from "rehype-raw";
// @ts-ignore – plain JavaScript config from the OEAPI submodule
import oeapi from "./base/oeapi/zudoku.config.mjs";

const config: ZudokuConfig = {
  markdown: {
    rehypePlugins: [rehypeRaw],
  },

  // Locally the site runs at /profile-aii. The GitHub Action sets the published path,
  // for example /profiles/aii/oeapi-v6.0/unreleased (see .github/workflows/docs.yml).
  basePath: process.env.ZUDOKU_PUBLIC_BASEPATH ?? "/profile-aii",
  prerender: false,

  redirects: [
    { from: "/", to: "/index/" },
    { from: "/index", to: "/index/" }
  ],

  site: {
    title: "OEAPI profile AII",
  },

  docs: {
    home: "/index",
    files: ["/index.mdx", "/docs/**/*.mdx"],
  },

  navigation: [
    { type: "link", to: "https://oeapi.eu", label: "OEAPI" },
    {
      type: "category",
      label: "Guide",
      items: [
        { type: "doc", file: "index", label: "Introduction" },
        { type: "doc", file: "background", label: "Background" },
        {
          type: "category",
          label: "Processes",
          items: [{ type: "doc", file: "processes/programme-publication", label: "Publishing a programme" }],
        },
        { type: "doc", file: "mapping-rio", label: "Mapping to RIO" },
        { type: "doc", file: "examples", label: "Examples" },
        { type: "doc", file: "changelog", label: "Changelog" },
      ],
    },
    { type: "link", to: "api", label: "API Reference" },
  ],

  apis: {
    type: "file",
    input: "build/profile-aii.zudoku.json",
    path: "api",
    options: {
      expandAllTags: false,
    },
  },

  theme: oeapi.theme,
};

export default config;
