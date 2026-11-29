/**
 * lib/scholarMedia.ts
 *
 * Unified media infrastructure for Authentic Audio & Video Lecture Series
 * Supports:
 *  1. Dr. Israr Ahmed (Bayan-ul-Quran)
 *  2. Dr. Farhat Hashmi (Taleem-ul-Quran / Al-Huda)
 *  3. Ustadh Nouman Ali Khan (Bayyinah - The Divine Speech)
 */

import israrAudioMapRaw from "./israrAudioMap.json";
import israrVideoMapRaw from "./israrVideoMap.json";
import farhatAudioMapRaw from "./farhatAudioMap.json";
import farhatVideoMapRaw from "./farhatVideoMap.json";
import noumanVideoMapRaw from "./noumanVideoMap.json";
import { SURAHS_DATA } from "./surahsData";

export interface ScholarAudioPart {
  partNumber: number;
  totalParts: number;
  filename: string;
  url: string;
  label: string;
  shortLabel: string;
  rangeLabel?: string;
  startAyah?: number;
  endAyah?: number;
}

export interface DivineSpeechEpisode {
  episodeNumber: number;
  videoId: string;
  duration: string;
  title: string;
  rawTitle: string;
}

export type ScholarId = "israr" | "farhat" | "nouman";

export interface ScholarMedia {
  scholarId: ScholarId;
  scholarName: string;
  scholarTitle: string;
  seriesTitle: string;
  seriesSubtitle: string;
  portraitUrl: string;
  surahNumber: number;
  surahName: string;
  arabicName?: string;
  audioUrl: string;
  audioParts: ScholarAudioPart[];
  youtubeVideoId?: string;
  playlistId?: string;
  youtubeEmbedUrl: string;
  youtubeWatchUrl: string;
  youtubeSearchQuery: string;
  archiveBaseUrl: string;
  hasSpecificCoverage?: boolean;
  isEpisodeSeries?: boolean;
  episodeDuration?: string;
}

const israrAudioMap = israrAudioMapRaw as Record<string, string[]>;
const israrVideoMap = israrVideoMapRaw as Record<string, string>;
const farhatAudioMap = farhatAudioMapRaw as Record<string, string[]>;
const farhatVideoMap = farhatVideoMapRaw as Record<
  string,
  {
    title: string;
    videoId?: string | null;
    playlistId?: string | null;
    hasSpecificCoverage?: boolean;
  }
>;
const noumanVideoMap = noumanVideoMapRaw as {
  playlistId: string;
  seriesTitle: string;
  seriesSubtitle: string;
  scholarName: string;
  language: string;
  episodes: DivineSpeechEpisode[];
};

export const DIVINE_SPEECH_PLAYLIST_ID =
  noumanVideoMap.playlistId || "PLutdSTmJ7bAIufpvOMCG1w7GV2hhF1BxY";
export const DIVINE_SPEECH_EPISODES: DivineSpeechEpisode[] = noumanVideoMap.episodes;

/**
 * Resolve a 1-based episode from The Divine Speech series, clamped to available range.
 */
export function getDivineSpeechEpisode(episodeNumber: number): DivineSpeechEpisode {
  const total = DIVINE_SPEECH_EPISODES.length;
  const clamped = Math.max(1, Math.min(total, Number.isFinite(episodeNumber) ? Math.floor(episodeNumber) : 1));
  return DIVINE_SPEECH_EPISODES[clamped - 1];
}

export const BAYAN_UL_QURAN_PLAYLIST_ID = "PLcWR-ibc7-PJzjJrSjXu7zTe7kWFPmDd5";
export const FARHAT_DEFAULT_PLAYLIST_ID = "PLgWtzr2mgrK2bPNdGq_90qfVFIfZPJTa9";
export const FARHAT_FALLBACK_VIDEO_ID = "wnI-BKTp_gM";
export const ISRAR_ARCHIVE_BASE = "https://archive.org/download/BayanUlQuranByDr.IsrarAhmed";
export const FARHAT_ARCHIVE_BASE = "https://archive.org/download/Quran-Urdu-Word-by-Word-Lafzi-Audio-by-Dr-Farhat-Hashmi";

function buildIsrarAudioParts(fileList: string[], surahNumber: number): ScholarAudioPart[] {
  const maxAyah = SURAHS_DATA[surahNumber - 1]?.numberOfAyahs;
  const totalParts = fileList.length;

  return fileList.map((filename, index) => {
    const partNumber = index + 1;
    const url = `${ISRAR_ARCHIVE_BASE}/${encodeURIComponent(filename)}`;

    if (totalParts === 1) {
      const rangeLabel = maxAyah ? `Ayah 1–${maxAyah}` : undefined;
      return {
        partNumber: 1,
        totalParts: 1,
        filename,
        url,
        shortLabel: "Full Lecture",
        rangeLabel,
        label: rangeLabel ? `Full Lecture (${rangeLabel})` : "Full Lecture",
        startAyah: 1,
        endAyah: maxAyah,
      };
    }

    const rangeMatch = filename.match(/[\(\[]\s*0*(\d+)\s*TO\s*(0*(\d+)|End)\s*[\)\]]/i);
    if (rangeMatch) {
      const startAyah = parseInt(rangeMatch[1], 10);
      const isEnd = /end/i.test(rangeMatch[2]);
      const endAyah = isEnd ? maxAyah : parseInt(rangeMatch[3], 10);
      const rangeLabel = endAyah ? `Ayah ${startAyah}–${endAyah}` : `Ayah ${startAyah}–End`;
      return {
        partNumber,
        totalParts,
        filename,
        url,
        shortLabel: `Part ${partNumber}`,
        rangeLabel,
        label: `Part ${partNumber} (${rangeLabel})`,
        startAyah,
        endAyah,
      };
    }

    return {
      partNumber,
      totalParts,
      filename,
      url,
      shortLabel: `Part ${partNumber}`,
      label: `Part ${partNumber} of ${totalParts}`,
    };
  });
}

function buildFarhatAudioParts(fileList: string[], surahNumber: number): ScholarAudioPart[] {
  const maxAyah = SURAHS_DATA[surahNumber - 1]?.numberOfAyahs;
  const totalParts = fileList.length;

  return fileList.map((filename, index) => {
    const partNumber = index + 1;
    const url = `${FARHAT_ARCHIVE_BASE}/${encodeURIComponent(filename)}`;

    const rangeMatch = filename.match(/(\d+)\s*[-–]\s*(\d+)/);
    if (rangeMatch) {
      const startAyah = parseInt(rangeMatch[1], 10);
      const endAyah = parseInt(rangeMatch[2], 10);
      const rangeLabel = `Ayah ${startAyah}–${endAyah}`;
      if (totalParts === 1) {
        return {
          partNumber: 1,
          totalParts: 1,
          filename,
          url,
          shortLabel: "Full Lecture",
          rangeLabel,
          label: `Full Lecture (${rangeLabel})`,
          startAyah,
          endAyah,
        };
      }
      return {
        partNumber,
        totalParts,
        filename,
        url,
        shortLabel: `Part ${partNumber}`,
        rangeLabel,
        label: `Part ${partNumber} (${rangeLabel})`,
        startAyah,
        endAyah,
      };
    }

    if (totalParts === 1) {
      const rangeLabel = maxAyah ? `Ayah 1–${maxAyah}` : undefined;
      return {
        partNumber: 1,
        totalParts: 1,
        filename,
        url,
        shortLabel: "Full Lecture",
        rangeLabel,
        label: rangeLabel ? `Full Lecture (${rangeLabel})` : "Full Lecture",
        startAyah: 1,
        endAyah: maxAyah,
      };
    }

    return {
      partNumber,
      totalParts,
      filename,
      url,
      shortLabel: `Part ${partNumber}`,
      label: `Part ${partNumber} of ${totalParts}`,
    };
  });
}

/**
 * Finds the 0-based audio part index covering the given 1-based ayahNumber.
 * Falls back to 0 if no range matches.
 */
export function findPartIndexForAyah(parts: ScholarAudioPart[], ayahNumber?: number): number {
  if (!parts || parts.length <= 1 || !ayahNumber || ayahNumber < 1) return 0;
  const exactIdx = parts.findIndex(
    (p) =>
      typeof p.startAyah === "number" &&
      typeof p.endAyah === "number" &&
      ayahNumber >= p.startAyah &&
      ayahNumber <= p.endAyah
  );
  if (exactIdx !== -1) return exactIdx;

  // Fallback for open-ended last part
  for (let i = parts.length - 1; i >= 0; i--) {
    const start = parts[i].startAyah;
    if (typeof start === "number" && ayahNumber >= start) {
      return i;
    }
  }
  return 0;
}

/**
 * Estimates a proportional [0, 0.95] offset within a part's audio for a given ayah.
 */
export function getEstimatedOffsetRatio(
  part: ScholarAudioPart | undefined,
  ayahNumber?: number
): number {
  if (!part || !ayahNumber || typeof part.startAyah !== "number" || typeof part.endAyah !== "number") {
    return 0;
  }
  const span = Math.max(1, part.endAyah - part.startAyah + 1);
  if (span <= 1 || ayahNumber <= part.startAyah) return 0;
  const offset = (ayahNumber - part.startAyah) / span;
  return Math.max(0, Math.min(0.95, offset));
}

/**
 * Check if author matches Dr. Israr Ahmed
 */
export function isDrIsrarAuthor(authorId?: number, authorName?: string, name?: string): boolean {
  if (authorId === 104 || authorId === 158 || authorId === 100158) return true;
  const combined = `${authorName || ""} ${name || ""}`.toLowerCase();
  return combined.includes("israr") || combined.includes("bayan-ul-quran") || combined.includes("بیان القرآن");
}

/**
 * Check if author matches Dr. Farhat Hashmi
 */
export function isDrFarhatAuthor(authorId?: number, authorName?: string, name?: string): boolean {
  if (authorId === 160 || authorId === 100160) return true;
  const combined = `${authorName || ""} ${name || ""}`.toLowerCase();
  return combined.includes("farhat") || combined.includes("hashmi") || combined.includes("فرحت") || combined.includes("ہاشمی") || combined.includes("taleem-ul-quran") || combined.includes("al-huda");
}

/**
 * Check if author matches Ustadh Nouman Ali Khan
 */
export function isNoumanAuthor(authorId?: number, authorName?: string, name?: string): boolean {
  if (authorId === 170 || authorId === 100170) return true;
  const combined = `${authorName || ""} ${name || ""}`.toLowerCase();
  return (
    combined.includes("nouman") ||
    combined.includes("numan") ||
    combined.includes("bayyinah") ||
    combined.includes("divine speech") ||
    combined.includes("akhri moujza")
  );
}

/**
 * Check if author has an authentic multimedia audio & video lecture series
 */
export function isLectureAuthor(authorId?: number, authorName?: string, name?: string): boolean {
  return (
    isDrIsrarAuthor(authorId, authorName, name) ||
    isDrFarhatAuthor(authorId, authorName, name) ||
    isNoumanAuthor(authorId, authorName, name)
  );
}

/**
 * Get scholar identifier
 */
export function getScholarType(authorId?: number, authorName?: string, name?: string): ScholarId | null {
  if (isDrIsrarAuthor(authorId, authorName, name)) return "israr";
  if (isDrFarhatAuthor(authorId, authorName, name)) return "farhat";
  if (isNoumanAuthor(authorId, authorName, name)) return "nouman";
  return null;
}

/**
 * Get scholar media for a specific scholar and Surah (or episode number for episode-based series)
 */
export function getScholarMedia(
  scholarType: ScholarId,
  surahNumber: number,
  surahName: string,
  arabicName?: string
): ScholarMedia {
  const numStr = String(surahNumber);

  if (scholarType === "nouman") {
    const ep = getDivineSpeechEpisode(surahNumber);
    const youtubeVideoId = ep.videoId;
    const youtubeSearchQuery = `Nouman Ali Khan The Divine Speech ${ep.title}`;
    const youtubeWatchUrl = `https://www.youtube.com/watch?v=${youtubeVideoId}&list=${DIVINE_SPEECH_PLAYLIST_ID}`;
    const youtubeEmbedUrl = `https://www.youtube-nocookie.com/embed/${youtubeVideoId}?autoplay=1&rel=0`;

    return {
      scholarId: "nouman",
      scholarName: "Ustadh Nouman Ali Khan",
      scholarTitle: "Bayyinah Institute",
      seriesTitle: "The Divine Speech",
      seriesSubtitle: "Akhri Moujza — Literary Miracle & Coherence of the Qur'an",
      portraitUrl: "/images/nouman-ali-khan.jpg",
      surahNumber: ep.episodeNumber,
      surahName: ep.title,
      arabicName: undefined,
      audioUrl: "",
      audioParts: [],
      youtubeVideoId,
      youtubeEmbedUrl,
      youtubeWatchUrl,
      youtubeSearchQuery,
      archiveBaseUrl: "",
      hasSpecificCoverage: true,
      isEpisodeSeries: true,
      episodeDuration: ep.duration,
    };
  }

  if (scholarType === "farhat") {
    const fileList = farhatAudioMap[numStr] || [];
    const audioParts: ScholarAudioPart[] = buildFarhatAudioParts(fileList, surahNumber);

    const defaultFilename = fileList[0] || `P01-L001C Al-Fatihah 1-7 Translation.mp3`;
    const audioUrl = audioParts.length > 0
      ? audioParts[0].url
      : `${FARHAT_ARCHIVE_BASE}/${encodeURIComponent(defaultFilename)}`;

    const surahVideoData = farhatVideoMap[numStr];
    // Surah 3 (Aal-e-Imran) default to verified official lecture wnI-BKTp_gM (Ep: 78 / Lesson 1: 1-32)
    const youtubeVideoId = surahVideoData?.videoId || (numStr === "3" ? "wnI-BKTp_gM" : undefined);
    const playlistId = surahVideoData?.playlistId || (numStr === "3" ? "PLxP7htsLk9TZqB4h37Q3huqHcCkLRFijS" : undefined);
    const hasSpecificCoverage = !!(surahVideoData?.hasSpecificCoverage || youtubeVideoId || playlistId);

    const youtubeSearchQuery = `Dr Farhat Hashmi Surah ${surahName} Tafseer Taleem ul Quran`;

    const youtubeWatchUrl = youtubeVideoId && playlistId
      ? `https://www.youtube.com/watch?v=${youtubeVideoId}&list=${playlistId}`
      : youtubeVideoId
      ? `https://www.youtube.com/watch?v=${youtubeVideoId}`
      : playlistId
      ? `https://www.youtube.com/playlist?list=${playlistId}`
      : `https://www.youtube.com/results?search_query=${encodeURIComponent(youtubeSearchQuery)}`;

    // Clean, direct YouTube embed (never use listType=search as it triggers "video unavailable")
    const youtubeEmbedUrl = youtubeVideoId
      ? `https://www.youtube-nocookie.com/embed/${youtubeVideoId}?autoplay=1&rel=0`
      : playlistId
      ? `https://www.youtube-nocookie.com/embed/videoseries?list=${playlistId}&autoplay=1`
      : `https://www.youtube-nocookie.com/embed/${FARHAT_FALLBACK_VIDEO_ID}?autoplay=1&rel=0`;

    return {
      scholarId: "farhat",
      scholarName: "Dr. Farhat Hashmi",
      scholarTitle: "Al-Huda International",
      seriesTitle: "Taleem-ul-Quran (تعلیم القرآن)",
      seriesSubtitle: "Word-by-Word Urdu Translation & Tafseer Lecture Series",
      portraitUrl: "/images/dr-farhat-hashmi.jpg",
      surahNumber,
      surahName,
      arabicName,
      audioUrl,
      audioParts,
      youtubeVideoId,
      playlistId: playlistId || undefined,
      youtubeEmbedUrl,
      youtubeWatchUrl,
      youtubeSearchQuery,
      archiveBaseUrl: FARHAT_ARCHIVE_BASE,
      hasSpecificCoverage,
    };
  }

  // Default: Dr. Israr Ahmed
  const fileList = israrAudioMap[numStr] || [];
  const audioParts: ScholarAudioPart[] = buildIsrarAudioParts(fileList, surahNumber);

  const defaultFilename = fileList[0] || `${String(surahNumber).padStart(3, "0")}.mp3`;
  const audioUrl = audioParts.length > 0
    ? audioParts[0].url
    : `${ISRAR_ARCHIVE_BASE}/${encodeURIComponent(defaultFilename)}`;

  const youtubeVideoId = israrVideoMap[numStr];
  const youtubeSearchQuery = `Dr Israr Ahmed Bayan ul Quran Surah ${surahName}`;

  const youtubeWatchUrl = youtubeVideoId
    ? `https://www.youtube.com/watch?v=${youtubeVideoId}&list=${BAYAN_UL_QURAN_PLAYLIST_ID}`
    : `https://www.youtube.com/playlist?list=${BAYAN_UL_QURAN_PLAYLIST_ID}`;

  const youtubeEmbedUrl = youtubeVideoId
    ? `https://www.youtube-nocookie.com/embed/${youtubeVideoId}?autoplay=1&rel=0`
    : `https://www.youtube-nocookie.com/embed/videoseries?list=${BAYAN_UL_QURAN_PLAYLIST_ID}&autoplay=1`;

  return {
    scholarId: "israr",
    scholarName: "Dr. Israr Ahmed",
    scholarTitle: "Tanzeem-e-Islami",
    seriesTitle: "Bayan-ul-Quran (بیان القرآن)",
    seriesSubtitle: "Complete 114 Surah Original Audio & Video Tafseer Series",
    portraitUrl: "/images/dr-israr-ahmed.jpg",
    surahNumber,
    surahName,
    arabicName,
    audioUrl,
    audioParts,
    youtubeVideoId,
    youtubeEmbedUrl,
    youtubeWatchUrl,
    youtubeSearchQuery,
    archiveBaseUrl: ISRAR_ARCHIVE_BASE,
    hasSpecificCoverage: true,
  };
}

// Backward-compatible alias for existing imports
export const getDrIsrarMedia = (surahNumber: number, surahName: string) =>
  getScholarMedia("israr", surahNumber, surahName);
