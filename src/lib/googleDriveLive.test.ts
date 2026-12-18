import { describe, expect, it } from "vitest";
import {
  DRIVE_MIME,
  extractGoogleDriveFolderId,
  isRelevantToClient,
} from "./googleDriveLive";

describe("googleDriveLive helpers", () => {
  it("extracts Drive folder IDs from URLs and raw IDs", () => {
    expect(
      extractGoogleDriveFolderId("https://drive.google.com/drive/folders/1AbCdEfGhIjK99?usp=sharing")
    ).toBe("1AbCdEfGhIjK99");
    expect(
      extractGoogleDriveFolderId("https://drive.google.com/open?id=1XyZ_987")
    ).toBe("1XyZ_987");
    expect(extractGoogleDriveFolderId("  1RawFolderId  ")).toBe("1RawFolderId");
  });

  it("blocks personal or unrelated Drive files when no client/query/root context matches", () => {
    expect(
      isRelevantToClient(
        { name: "Personal Tax Return 2026", mimeType: DRIVE_MIME.sheet },
        {}
      )
    ).toBe(false);

    expect(
      isRelevantToClient(
        { name: "Family Vacation Budget", mimeType: DRIVE_MIME.sheet },
        { clientName: "AB Coffee", clientDomain: "abcoffee.in" }
      )
    ).toBe(false);

    // Unsupported non-work mime types (e.g. image/jpeg) are excluded even if name matches
    expect(
      isRelevantToClient(
        { name: "AB Coffee logo.jpg", mimeType: "image/jpeg" },
        { clientName: "AB Coffee", clientDomain: "abcoffee.in" }
      )
    ).toBe(false);
  });

  it("matches client-relevant folders and sheets by client name, domain, query, or agency root folder", () => {
    expect(
      isRelevantToClient(
        { name: "AB Coffee - Master SEP", mimeType: DRIVE_MIME.sheet },
        { clientName: "AB Coffee", clientDomain: "abcoffee.in" }
      )
    ).toBe(true);

    expect(
      isRelevantToClient(
        { name: "abcoffee SEO Tracker", mimeType: DRIVE_MIME.folder },
        { clientName: "Client X", clientDomain: "https://abcoffee.in/" }
      )
    ).toBe(true);

    expect(
      isRelevantToClient(
        { name: "Harbour Dental Folder", mimeType: DRIVE_MIME.folder, parents: ["root-clients-1"] },
        { rootFolderId: "root-clients-1" }
      )
    ).toBe(true);

    expect(
      isRelevantToClient(
        { name: "Q4 SEO Audit Sheet", mimeType: DRIVE_MIME.sheet },
        { query: "SEO Audit" }
      )
    ).toBe(true);
  });
});
