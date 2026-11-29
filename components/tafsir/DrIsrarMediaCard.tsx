"use client";

import React, { useState, useRef, useEffect, useMemo } from "react";
import Image from "next/image";
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Youtube,
  X,
  ExternalLink,
  FastForward,
  Rewind,
  Sparkles,
  Minimize2,
  Layers,
  RefreshCw,
  Loader2,
  Info,
  ChevronLeft,
  ChevronRight,
  SkipBack,
  SkipForward,
  ArrowUp,
  Headphones,
  Compass,
} from "lucide-react";
import {
  getScholarMedia,
  ScholarId,
  findPartIndexForAyah,
  getEstimatedOffsetRatio,
} from "@/lib/scholarMedia";
import { useDrIsrarPlayer } from "@/lib/providers/DrIsrarPlayerContext";
import { cn } from "@/lib/utils";

export interface PlayPartRequest {
  partIndex: number;
  ayahNumber?: number;
  timestamp: number;
}

interface DrIsrarMediaCardProps {
  surahNumber: number;
  surahName: string;
  arabicName?: string;
  scholarId?: ScholarId;
  activeAyah?: number;
  onJumpToAyah?: (ayahNumber: number) => void;
  playPartRequest?: PlayPartRequest | null;
  onPlaybackStateChange?: (state: { selectedPartIndex: number; isPlaying: boolean }) => void;
  onNavigateEpisode?: (episodeNumber: number) => void;
  totalEpisodes?: number;
}

export default function DrIsrarMediaCard({
  surahNumber,
  surahName,
  arabicName,
  scholarId = "israr",
  activeAyah,
  onJumpToAyah,
  playPartRequest,
  onPlaybackStateChange,
  onNavigateEpisode,
  totalEpisodes,
}: DrIsrarMediaCardProps) {
  const media = useMemo(
    () => getScholarMedia(scholarId, surahNumber, surahName, arabicName),
    [scholarId, surahNumber, surahName, arabicName]
  );
  const player = useDrIsrarPlayer();

  // Compute the lecture part index matching the currently viewed ayah
  const matchedPartIndex = useMemo(
    () => findPartIndexForAyah(media.audioParts, activeAyah),
    [media.audioParts, activeAyah]
  );

  // Audio state
  const [selectedPartIndex, setSelectedPartIndex] = useState<number>(() =>
    findPartIndexForAyah(media.audioParts, activeAyah)
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [isMuted, setIsMuted] = useState(false);
  const [audioError, setAudioError] = useState(false);
  const [isRetryingAudio, setIsRetryingAudio] = useState(false);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [isCardVisible, setIsCardVisible] = useState(true);
  const [miniBarDismissed, setMiniBarDismissed] = useState(false);
  const [manualPartPinned, setManualPartPinned] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const partPillsContainerRef = useRef<HTMLDivElement | null>(null);
  const pendingAutoPlayRef = useRef<boolean>(false);

  const totalParts = media.audioParts.length;
  const currentPart = totalParts > 0 ? media.audioParts[selectedPartIndex] || media.audioParts[0] : undefined;
  const nextPart =
    totalParts > 1 && selectedPartIndex + 1 < totalParts
      ? media.audioParts[selectedPartIndex + 1]
      : undefined;

  // Active audio URL based on selected part
  const currentAudioUrl = currentPart ? currentPart.url : media.audioUrl;

  // Active video embed (syncs playlist index when Dr. Farhat playlist is used on part > 0)
  const activeVideoEmbedUrl = useMemo(() => {
    if (scholarId === "farhat" && media.playlistId && selectedPartIndex > 0) {
      return `https://www.youtube-nocookie.com/embed/videoseries?list=${media.playlistId}&index=${selectedPartIndex}&autoplay=1&rel=0`;
    }
    return media.youtubeEmbedUrl;
  }, [scholarId, media.playlistId, media.youtubeEmbedUrl, selectedPartIndex]);

  const activeVideoWatchUrl = media.youtubeWatchUrl;

  // Notify parent of playback state changes (for inline part dividers)
  useEffect(() => {
    onPlaybackStateChange?.({ selectedPartIndex, isPlaying });
  }, [selectedPartIndex, isPlaying, onPlaybackStateChange]);

  // Observe whether the top media card is in the viewport
  useEffect(() => {
    const el = cardRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsCardVisible(entry.isIntersecting);
      },
      { threshold: 0.05 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [surahNumber, scholarId]);

  // Reset state when surah or scholar changes
  useEffect(() => {
    const initialIdx = findPartIndexForAyah(media.audioParts, activeAyah);
    pendingAutoPlayRef.current = false;
    setIsPlaying(false);
    setIsLoadingAudio(false);
    setCurrentTime(0);
    setDuration(0);
    setAudioError(false);
    setManualPartPinned(false);
    setMiniBarDismissed(false);
    setSelectedPartIndex(initialIdx);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
  }, [surahNumber, scholarId]);

  // Auto-sync selectedPartIndex with activeAyah while audio is NOT playing (and user hasn't manually pinned a part)
  useEffect(() => {
    if (!isPlaying && !manualPartPinned && totalParts > 1) {
      if (matchedPartIndex !== selectedPartIndex) {
        setSelectedPartIndex(matchedPartIndex);
        setCurrentTime(0);
        setDuration(0);
      }
    }
  }, [matchedPartIndex, isPlaying, manualPartPinned, totalParts, selectedPartIndex]);

  // Keep active part pill scrolled into view horizontally inside its strip
  useEffect(() => {
    const container = partPillsContainerRef.current;
    if (!container) return;
    const activeChip = container.querySelector<HTMLElement>(`[data-part-chip="${selectedPartIndex}"]`);
    if (activeChip) {
      const chipLeft = activeChip.offsetLeft;
      const chipWidth = activeChip.offsetWidth;
      const targetScroll = chipLeft - container.clientWidth / 2 + chipWidth / 2;
      container.scrollTo({ left: Math.max(0, targetScroll), behavior: "smooth" });
    }
  }, [selectedPartIndex]);

  // Handle external play-part requests (e.g. clicking "Play Part 2" on an inline verse divider)
  useEffect(() => {
    if (!playPartRequest) return;
    const targetIdx = Math.max(0, Math.min(totalParts - 1, playPartRequest.partIndex));
    setMiniBarDismissed(false);
    setManualPartPinned(true);

    if (player.isOpen) {
      player.closePlayer();
    }

    if (targetIdx !== selectedPartIndex) {
      pendingAutoPlayRef.current = true;
      setSelectedPartIndex(targetIdx);
    } else if (audioRef.current) {
      setAudioError(false);
      setIsLoadingAudio(true);
      audioRef.current
        .play()
        .then(() => {
          setIsPlaying(true);
          setIsLoadingAudio(false);
        })
        .catch(() => {
          setIsLoadingAudio(false);
          setAudioError(true);
        });
    }
  }, [playPartRequest]);

  // Reload audio when selectedPartIndex changes (and auto-play if transitioning or requested)
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !currentAudioUrl) return;

    const shouldPlay = isPlaying || pendingAutoPlayRef.current;
    pendingAutoPlayRef.current = false;

    setCurrentTime(0);
    setDuration(0);
    setAudioError(false);
    audio.load();
    audio.playbackRate = playbackRate;
    audio.muted = isMuted;

    if (shouldPlay) {
      setMiniBarDismissed(false);
      setIsLoadingAudio(true);
      audio
        .play()
        .then(() => {
          setIsPlaying(true);
          setIsLoadingAudio(false);
        })
        .catch(() => {
          setIsPlaying(false);
          setIsLoadingAudio(false);
          setAudioError(true);
        });
    }
  }, [selectedPartIndex, currentAudioUrl]);

  // If global video player is opened, stop audio playback
  useEffect(() => {
    if (player.isOpen && isPlaying && audioRef.current) {
      audioRef.current.pause();
      setIsPlaying(false);
      setIsLoadingAudio(false);
    }
  }, [player.isOpen, isPlaying]);

  // Select a specific part cleanly
  const selectPart = (idx: number, autoPlay = false, jumpReader = false) => {
    if (idx < 0 || idx >= totalParts) return;
    setManualPartPinned(true);
    setMiniBarDismissed(false);

    const targetPart = media.audioParts[idx];
    if (jumpReader && onJumpToAyah && typeof targetPart?.startAyah === "number") {
      onJumpToAyah(targetPart.startAyah);
    }

    if (idx === selectedPartIndex) {
      if (autoPlay && !isPlaying) {
        togglePlay();
      }
      return;
    }

    if (autoPlay || isPlaying) {
      if (player.isOpen) {
        player.closePlayer();
      }
      pendingAutoPlayRef.current = true;
    }
    setSelectedPartIndex(idx);
  };

  // Audio Controls
  const togglePlay = () => {
    if (!audioRef.current || !currentAudioUrl) return;
    setMiniBarDismissed(false);
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
      setIsLoadingAudio(false);
    } else {
      if (player.isOpen) {
        player.closePlayer();
      }
      setAudioError(false);
      setIsLoadingAudio(true);
      audioRef.current.playbackRate = playbackRate;
      audioRef.current
        .play()
        .then(() => {
          setIsPlaying(true);
          setIsLoadingAudio(false);
          setAudioError(false);
        })
        .catch((e) => {
          console.warn("Audio playback issue:", e);
          setIsLoadingAudio(false);
          setAudioError(true);
        });
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const time = Number(e.target.value);
    setCurrentTime(time);
    if (audioRef.current) {
      audioRef.current.currentTime = time;
    }
  };

  const skipSeconds = (seconds: number) => {
    if (!audioRef.current) return;
    const newTime = Math.min(Math.max(0, audioRef.current.currentTime + seconds), duration || 9999);
    audioRef.current.currentTime = newTime;
    setCurrentTime(newTime);
  };

  const toggleMute = () => {
    if (!audioRef.current) return;
    audioRef.current.muted = !isMuted;
    setIsMuted(!isMuted);
  };

  const cycleSpeed = () => {
    if (!audioRef.current) return;
    const speeds = [1, 1.25, 1.5, 1.75, 2];
    const nextIdx = (speeds.indexOf(playbackRate) + 1) % speeds.length;
    const nextSpeed = speeds[nextIdx];
    audioRef.current.playbackRate = nextSpeed;
    setPlaybackRate(nextSpeed);
  };

  const retryAudioStream = () => {
    if (!audioRef.current) return;
    setIsRetryingAudio(true);
    setAudioError(false);
    setIsLoadingAudio(true);
    audioRef.current.load();
    audioRef.current
      .play()
      .then(() => {
        setIsPlaying(true);
        setIsLoadingAudio(false);
        setIsRetryingAudio(false);
      })
      .catch(() => {
        setIsPlaying(false);
        setIsLoadingAudio(false);
        setIsRetryingAudio(false);
        setAudioError(true);
      });
  };

  const formatTime = (secs: number) => {
    if (isNaN(secs) || secs < 0) return "00:00";
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = Math.floor(secs % 60);
    if (h > 0) {
      return `${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
    }
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  // Proportional timestamp jump for an ayah inside a longer audio segment
  const estimatedSeekTime = useMemo(() => {
    if (!currentPart || !activeAyah || duration < 120) return null;
    if (
      typeof currentPart.startAyah !== "number" ||
      typeof currentPart.endAyah !== "number" ||
      activeAyah < currentPart.startAyah ||
      activeAyah > currentPart.endAyah
    ) {
      return null;
    }
    if (activeAyah <= currentPart.startAyah + 1) return null;
    const ratio = getEstimatedOffsetRatio(currentPart, activeAyah);
    const secs = Math.floor(ratio * duration);
    if (secs < 30) return null;
    return secs;
  }, [currentPart, activeAyah, duration]);

  const seekToEstimatedAyah = () => {
    if (estimatedSeekTime === null || !audioRef.current) return;
    audioRef.current.currentTime = estimatedSeekTime;
    setCurrentTime(estimatedSeekTime);
    if (!isPlaying) {
      togglePlay();
    }
  };

  // Launch Video
  const launchVideo = (mode: "docked" | "floating") => {
    if (audioRef.current && isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
      setIsLoadingAudio(false);
    }
    player.openPlayer(surahNumber, surahName, arabicName, mode, scholarId);
  };

  const isDockedActive = player.isOpen && player.viewMode === "docked" && player.scholarId === scholarId;
  const isFloatingNouman = player.isOpen && player.viewMode === "floating" && player.scholarId === "nouman";
  const episodeTotal = totalEpisodes || 63;

  const progressRatio = duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0;
  const isNearPartEnd = totalParts > 1 && nextPart && (progressRatio >= 0.88 || (duration > 0 && duration - currentTime <= 60));
  const showMismatchSwitch =
    totalParts > 1 &&
    typeof activeAyah === "number" &&
    matchedPartIndex !== selectedPartIndex &&
    media.audioParts[matchedPartIndex];

  const showFloatingMiniBar =
    !media.isEpisodeSeries &&
    totalParts > 0 &&
    !isCardVisible &&
    !player.isOpen &&
    (!miniBarDismissed || isPlaying);

  return (
    <div ref={cardRef} className="w-full">
      {/* HTML5 Audio Element when audio is available */}
      {currentAudioUrl && (
        <audio
          ref={audioRef}
          src={currentAudioUrl}
          preload="metadata"
          onTimeUpdate={() => {
            if (audioRef.current && !isScrubbing) {
              setCurrentTime(audioRef.current.currentTime);
            }
          }}
          onLoadedMetadata={() => {
            if (audioRef.current) {
              setDuration(audioRef.current.duration);
              audioRef.current.playbackRate = playbackRate;
              setIsLoadingAudio(false);
              setAudioError(false);
            }
          }}
          onWaiting={() => setIsLoadingAudio(true)}
          onPlaying={() => {
            setIsLoadingAudio(false);
            setIsPlaying(true);
            setAudioError(false);
          }}
          onEnded={() => {
            setCurrentTime(0);
            if (selectedPartIndex + 1 < totalParts) {
              pendingAutoPlayRef.current = true;
              setSelectedPartIndex((prev) => prev + 1);
            } else {
              setIsPlaying(false);
            }
          }}
          onError={() => {
            setIsLoadingAudio(false);
            setIsPlaying(false);
            setAudioError(true);
          }}
        />
      )}

      {/* =========================================================================
          EMBEDDED EPISODE VIDEO VIEWPORT (For The Divine Speech episode series)
          ========================================================================= */}
      {media.isEpisodeSeries && !isFloatingNouman && media.youtubeVideoId && (
        <div className="w-full mb-4 rounded-2xl border border-border bg-card overflow-hidden shadow-sm animate-in fade-in duration-300">
          <div className="flex items-center justify-between px-3 sm:px-4 py-2.5 bg-muted/60 border-b border-border gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Youtube size={15} className="text-accent shrink-0" />
              <span className="text-xs sm:text-sm font-bold text-foreground truncate">
                {media.scholarName} • {media.surahName}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => launchVideo("floating")}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-accent/10 hover:bg-accent/20 text-accent transition-colors cursor-pointer"
                title="Pop out Floating Picture-in-Picture Video"
              >
                <Layers size={13} />
                <span className="hidden sm:inline">Floating PiP</span>
              </button>

              <a
                href={activeVideoWatchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="p-1.5 rounded-lg border border-border hover:bg-muted text-muted-foreground hover:text-foreground transition-colors inline-flex items-center"
                title="Open on YouTube"
              >
                <ExternalLink size={13} />
              </a>
            </div>
          </div>

          <div className="relative w-full aspect-video max-h-[420px] bg-black">
            <iframe
              key={media.youtubeVideoId}
              src={
                isDockedActive
                  ? activeVideoEmbedUrl
                  : `https://www.youtube-nocookie.com/embed/${media.youtubeVideoId}?rel=0`
              }
              title={`${media.scholarName} - ${media.surahName}`}
              className="absolute inset-0 size-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              referrerPolicy="strict-origin-when-cross-origin"
              allowFullScreen
            />
          </div>

          <div className="px-3 sm:px-4 py-2 bg-card/60 flex items-center justify-between gap-2 text-xs text-muted-foreground border-t border-border">
            <span className="truncate">
              Episode {media.surahNumber} of {episodeTotal}
              {media.episodeDuration ? ` • ${media.episodeDuration}` : ""}
            </span>

            {onNavigateEpisode && (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onNavigateEpisode(Math.max(1, media.surahNumber - 1))}
                  disabled={media.surahNumber <= 1}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border bg-card hover:bg-muted text-foreground text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <ChevronLeft size={13} />
                  <span>Previous</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateEpisode(Math.min(episodeTotal, media.surahNumber + 1))}
                  disabled={media.surahNumber >= episodeTotal}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border bg-card hover:bg-muted text-foreground text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <span>Next</span>
                  <ChevronRight size={13} />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =========================================================================
          DOCKED VIDEO VIEWPORT (Split-screen header dock for Surah series)
          ========================================================================= */}
      {!media.isEpisodeSeries && isDockedActive && (
        <div className="w-full mb-4 rounded-2xl border border-accent/40 bg-card overflow-hidden shadow-xl animate-in fade-in duration-300">
          <div className="flex items-center justify-between px-3 sm:px-4 py-2.5 bg-muted/80 border-b border-border">
            <div className="flex items-center gap-2 min-w-0">
              <Youtube size={15} className="text-accent shrink-0" />
              <span className="text-xs sm:text-sm font-bold text-foreground truncate">
                {media.scholarName} • Surah {surahName}
                {scholarId === "israr" ? " (Full Surah Video)" : ""}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                onClick={() => player.setVideoMode("floating")}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-accent/10 hover:bg-accent/20 text-accent transition-colors cursor-pointer"
                title="Pop out Floating Picture-in-Picture Video"
              >
                <Layers size={13} />
                <span className="hidden sm:inline">Floating PiP</span>
              </button>

              <button
                onClick={() => player.setIsMinimized(true)}
                className="p-1 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                title="Minimize Video"
              >
                <Minimize2 size={14} />
              </button>

              <button
                onClick={player.closePlayer}
                className="p-1 rounded-lg hover:bg-muted text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
                title="Close Video"
              >
                <X size={15} />
              </button>
            </div>
          </div>

          {/* Video Iframe Viewport */}
          <div className="relative w-full aspect-video max-h-[360px] sm:max-h-[420px] bg-black">
            <iframe
              src={activeVideoEmbedUrl}
              title={`${media.scholarName} ${media.seriesTitle} Surah ${surahName}`}
              className="absolute inset-0 size-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              referrerPolicy="strict-origin-when-cross-origin"
              allowFullScreen
            />
          </div>

          <div className="px-3 sm:px-4 py-2 bg-card/60 flex items-center justify-between gap-2 text-xs text-muted-foreground border-t border-border">
            <span className="truncate">
              {totalParts > 1
                ? `Tip: Use the ${totalParts} Audio Parts below to jump directly by Ayah range.`
                : "Watching lecture alongside Qur'an commentary"}
            </span>
            <button
              onClick={() => player.setVideoMode("floating")}
              className="text-accent hover:underline font-semibold cursor-pointer shrink-0 ml-2"
            >
              Pop out PiP ↗
            </button>
          </div>
        </div>
      )}

      {/* =========================================================================
          MAIN INLINE MEDIA CARD
          ========================================================================= */}
      <div className="w-full my-4 rounded-2xl border border-border bg-card/95 shadow-sm backdrop-blur p-4 sm:p-5 transition-all">
        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 sm:gap-5">
          {/* Portrait */}
          <div className="relative size-16 sm:size-20 shrink-0 rounded-2xl overflow-hidden border border-accent/30 bg-accent/10 p-1 shadow-inner flex items-center justify-center">
            <Image
              src={media.portraitUrl}
              alt={media.scholarName}
              fill
              className="object-cover rounded-xl"
              sizes="(max-width: 640px) 64px, 80px"
              priority
              unoptimized
            />
            {isLoadingAudio && (
              <div className="absolute inset-0 bg-background/60 backdrop-blur-[1px] flex items-center justify-center">
                <Loader2 size={22} className="animate-spin text-accent" />
              </div>
            )}
          </div>

          {/* Info & Controls */}
          <div className="flex-1 flex flex-col justify-between text-center sm:text-left min-w-0 w-full">
            <div>
              <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap mb-1">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-accent/10 border border-accent/25 text-accent font-semibold text-[11px] uppercase tracking-wider">
                  <Sparkles size={11} className="text-accent" />
                  Authentic Lecture Series
                </span>
                <span className="text-[11px] text-muted-foreground font-medium">
                  {media.seriesTitle}
                </span>
              </div>

              <h3 className="text-base sm:text-lg font-bold text-foreground truncate">
                {media.isEpisodeSeries
                  ? media.surahName
                  : `${media.scholarName} • Surah ${surahName} ${arabicName ? `(${arabicName})` : ""}`}
              </h3>

              <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap mt-1">
                <p className="text-xs text-muted-foreground">
                  {media.isEpisodeSeries
                    ? `${media.scholarName} • Episode ${media.surahNumber} of ${episodeTotal}${
                        media.episodeDuration ? ` (${media.episodeDuration})` : ""
                      }`
                    : totalParts > 1
                    ? `${totalParts}-Part Audio Tafsir • Split by Ayah Range`
                    : `${media.scholarTitle} Authentic Archive • Full Surah Audio`}
                </p>

                {currentPart?.rangeLabel && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-accent/10 border border-accent/30 text-[11px] font-semibold text-accent">
                    <Headphones size={11} />
                    {totalParts > 1
                      ? `Part ${selectedPartIndex + 1} of ${totalParts} • ${currentPart.rangeLabel}`
                      : currentPart.rangeLabel}
                  </span>
                )}
              </div>
            </div>

            {/* ===============================================================
                MULTI-PART LECTURE STRIP (Makes Part 1, Part 2, Part 3 unmistakable)
               =============================================================== */}
            {totalParts > 1 && (
              <div className="mt-3 pt-3 border-t border-border/60 space-y-2 text-left">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="font-bold text-foreground">
                      Lecture Parts ({selectedPartIndex + 1}/{totalParts})
                    </span>
                    {currentPart?.rangeLabel && (
                      <span className="text-muted-foreground">
                        — Currently covering <strong className="text-accent">{currentPart.rangeLabel}</strong>
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => selectPart(selectedPartIndex - 1, isPlaying, true)}
                      disabled={selectedPartIndex <= 0}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-border bg-card hover:bg-muted text-[11px] font-medium text-foreground transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      title="Previous Lecture Part"
                    >
                      <ChevronLeft size={12} />
                      <span>Prev Part</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => selectPart(selectedPartIndex + 1, isPlaying, true)}
                      disabled={selectedPartIndex >= totalParts - 1}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-border bg-card hover:bg-muted text-[11px] font-medium text-foreground transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      title="Next Lecture Part"
                    >
                      <span>Next Part</span>
                      <ChevronRight size={12} />
                    </button>
                  </div>
                </div>

                {/* Segmented Part Progress Overview Bar */}
                <div className="flex items-center gap-1 w-full" aria-label="Lecture part segments">
                  {media.audioParts.map((part, idx) => {
                    const isSelected = idx === selectedPartIndex;
                    const isPast = idx < selectedPartIndex;
                    return (
                      <button
                        key={`seg-${part.filename}`}
                        type="button"
                        onClick={() => selectPart(idx, isPlaying)}
                        title={part.label}
                        className="group relative flex-1 h-2 rounded-full bg-muted overflow-hidden cursor-pointer transition-all"
                      >
                        <div
                          className={cn(
                            "h-full transition-all duration-150 rounded-full",
                            isSelected
                              ? "bg-accent"
                              : isPast
                              ? "bg-accent/45 group-hover:bg-accent/70"
                              : "bg-transparent group-hover:bg-accent/25"
                          )}
                          style={{
                            width: isSelected
                              ? `${Math.max(12, Math.round(progressRatio * 100))}%`
                              : isPast
                              ? "100%"
                              : "100%",
                          }}
                        />
                      </button>
                    );
                  })}
                </div>

                {/* Scrollable Part Selector Pills */}
                <div
                  ref={partPillsContainerRef}
                  className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 pt-0.5"
                >
                  {media.audioParts.map((part, idx) => {
                    const isSelected = idx === selectedPartIndex;
                    const matchesReadingAyah =
                      typeof activeAyah === "number" && idx === matchedPartIndex && !isSelected;
                    return (
                      <button
                        key={part.filename}
                        type="button"
                        data-part-chip={idx}
                        onClick={() => selectPart(idx, isPlaying)}
                        className={cn(
                          "shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-all cursor-pointer",
                          isSelected
                            ? "bg-accent text-accent-foreground border-accent font-semibold shadow-sm"
                            : matchesReadingAyah
                            ? "bg-accent/10 border-accent/50 text-accent hover:bg-accent/15"
                            : "bg-card/80 border-border text-muted-foreground hover:text-foreground hover:border-accent/40"
                        )}
                      >
                        <span>Part {idx + 1}</span>
                        {part.rangeLabel && (
                          <span
                            className={cn(
                              "text-[10px]",
                              isSelected ? "text-accent-foreground/90" : "opacity-80"
                            )}
                          >
                            • {part.rangeLabel.replace("Ayah ", "")}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Audio Timeline Scrubber */}
            {totalParts > 0 && (
              <div className="mt-3 flex flex-col gap-1.5 w-full">
                {/* Contextual Transition / Ayah Seek Cue Bar */}
                {(isScrubbing || isNearPartEnd || showMismatchSwitch || estimatedSeekTime !== null) && (
                  <div className="flex items-center justify-between gap-2 flex-wrap text-[11px] px-0.5">
                    {isScrubbing && nextPart && progressRatio >= 0.85 ? (
                      <span className="text-accent font-medium">
                        End of Part {selectedPartIndex + 1} → Continues in {nextPart.label}
                      </span>
                    ) : isNearPartEnd && nextPart ? (
                      <span className="text-accent font-medium">
                        Up next: {nextPart.label} (auto-plays next)
                      </span>
                    ) : showMismatchSwitch ? (
                      <button
                        type="button"
                        onClick={() => selectPart(matchedPartIndex, true)}
                        className="inline-flex items-center gap-1 text-accent hover:underline font-semibold cursor-pointer"
                      >
                        <Compass size={12} />
                        <span>
                          Reading Ayah {activeAyah} — Switch to {media.audioParts[matchedPartIndex].label}
                        </span>
                      </button>
                    ) : (
                      <span />
                    )}

                    {estimatedSeekTime !== null && Math.abs(currentTime - estimatedSeekTime) > 30 && (
                      <button
                        type="button"
                        onClick={seekToEstimatedAyah}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-accent/10 hover:bg-accent/20 border border-accent/30 text-accent font-semibold text-[10px] transition-colors cursor-pointer ml-auto"
                        title={`Estimate audio position for Ayah ${activeAyah}`}
                      >
                        <span>Jump near Ayah {activeAyah} (~{formatTime(estimatedSeekTime)})</span>
                      </button>
                    )}
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono text-muted-foreground w-11 text-right shrink-0">
                    {formatTime(currentTime)}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={duration || 100}
                    value={currentTime}
                    onMouseDown={() => setIsScrubbing(true)}
                    onMouseUp={() => setIsScrubbing(false)}
                    onTouchStart={() => setIsScrubbing(true)}
                    onTouchEnd={() => setIsScrubbing(false)}
                    onChange={handleSeek}
                    className="flex-1 h-1.5 bg-muted rounded-lg appearance-none cursor-pointer accent-accent"
                    aria-label="Audio progress"
                  />
                  <span className="text-[10px] font-mono text-muted-foreground w-11 text-left shrink-0">
                    {duration ? formatTime(duration) : "--:--"}
                  </span>
                </div>
              </div>
            )}

            {/* Action Buttons Toolbar */}
            <div className="flex items-center justify-between gap-2 flex-wrap pt-2.5 mt-1.5 border-t border-border/40">
              {/* Audio controls (for Dr Israr & Dr Farhat) */}
              {totalParts > 0 ? (
                <div className="flex items-center gap-1 sm:gap-1.5 flex-wrap">
                  {totalParts > 1 && (
                    <button
                      type="button"
                      onClick={() => selectPart(selectedPartIndex - 1, isPlaying)}
                      disabled={selectedPartIndex <= 0}
                      className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                      title="Previous Part"
                    >
                      <SkipBack size={14} />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => skipSeconds(-15)}
                    className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                    title="Rewind 15 seconds"
                  >
                    <Rewind size={15} />
                  </button>

                  <button
                    type="button"
                    onClick={togglePlay}
                    disabled={isLoadingAudio}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-accent text-accent-foreground font-bold text-xs shadow-sm hover:bg-accent/90 transition-all cursor-pointer disabled:opacity-85"
                  >
                    {isLoadingAudio ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : isPlaying ? (
                      <Pause size={14} />
                    ) : (
                      <Play size={14} className="fill-current" />
                    )}
                    <span>
                      {isLoadingAudio
                        ? "Buffering..."
                        : isPlaying
                        ? totalParts > 1
                          ? `Pause Part ${selectedPartIndex + 1}`
                          : "Pause Audio"
                        : totalParts > 1
                        ? `Play Part ${selectedPartIndex + 1}`
                        : "Play Audio"}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => skipSeconds(15)}
                    className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                    title="Forward 15 seconds"
                  >
                    <FastForward size={15} />
                  </button>

                  {totalParts > 1 && (
                    <button
                      type="button"
                      onClick={() => selectPart(selectedPartIndex + 1, isPlaying)}
                      disabled={selectedPartIndex >= totalParts - 1}
                      className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                      title="Next Part"
                    >
                      <SkipForward size={14} />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={cycleSpeed}
                    className="px-2 py-1 rounded-lg hover:bg-muted text-[11px] font-mono font-semibold text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                    title="Playback speed"
                  >
                    {playbackRate}x
                  </button>

                  <button
                    type="button"
                    onClick={toggleMute}
                    className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                    title={isMuted ? "Unmute" : "Mute"}
                  >
                    {isMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground font-medium flex items-center gap-1.5">
                    <Youtube size={15} className="text-accent" />
                    {media.isEpisodeSeries && isFloatingNouman
                      ? "Playing in Floating PiP window"
                      : "Full Video Lecture via YouTube"}
                  </span>
                </div>
              )}

              {/* Video controls */}
              <div className="flex items-center gap-1 sm:gap-2">
                {media.isEpisodeSeries ? (
                  <>
                    {isFloatingNouman && (
                      <button
                        type="button"
                        onClick={() => player.setVideoMode("docked")}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-accent/10 hover:bg-accent/20 text-accent border border-accent/30 font-semibold text-xs transition-colors cursor-pointer"
                        title="Dock video back to page"
                      >
                        <Youtube size={14} />
                        <span>Dock to Page</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => launchVideo("floating")}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-card hover:bg-muted text-foreground font-semibold text-xs transition-colors cursor-pointer"
                      title="Pop out Floating PiP Video"
                    >
                      <Layers size={14} className="text-accent" />
                      <span>Floating PiP</span>
                    </button>

                    <a
                      href={activeVideoWatchUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1.5 rounded-lg border border-border hover:bg-muted text-muted-foreground hover:text-foreground transition-colors inline-flex items-center"
                      title="Open on YouTube"
                    >
                      <ExternalLink size={13} />
                    </a>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => launchVideo("docked")}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-card hover:bg-muted text-foreground font-semibold text-xs transition-colors cursor-pointer"
                      title={
                        scholarId === "israr"
                          ? "Watch Full Surah Video Lecture"
                          : "Watch Video Lecture"
                      }
                    >
                      <Youtube size={14} className="text-accent" />
                      <span>{scholarId === "israr" ? "Full Surah Video" : "Watch Video"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => launchVideo("floating")}
                      className="p-1.5 rounded-lg border border-border hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                      title="Pop out Floating PiP Video"
                    >
                      <Layers size={14} className="text-accent" />
                    </button>

                    <a
                      href={activeVideoWatchUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1.5 rounded-lg border border-border hover:bg-muted text-muted-foreground hover:text-foreground transition-colors inline-flex items-center"
                      title="Open on YouTube"
                    >
                      <ExternalLink size={13} />
                    </a>
                  </>
                )}
              </div>
            </div>

            {/* Audio error banner with retry */}
            {audioError && (
              <div className="mt-2 p-2.5 rounded-xl bg-destructive/10 border border-destructive/30 text-destructive text-xs flex items-center justify-between gap-2 animate-in fade-in">
                <span>Network stream interrupted. Click to retry connection.</span>
                <button
                  type="button"
                  onClick={retryAudioStream}
                  disabled={isRetryingAudio}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-destructive text-destructive-foreground font-semibold text-[11px] hover:opacity-90 transition cursor-pointer"
                >
                  <RefreshCw size={11} className={isRetryingAudio ? "animate-spin" : ""} />
                  <span>Retry</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Informative Note for User */}
        <div className="mt-4 pt-3 border-t border-border/60 flex items-center justify-between gap-2 flex-wrap text-[11px] text-muted-foreground">
          <div className="flex items-center gap-2 min-w-0">
            <Info size={13} className="text-accent shrink-0" />
            <span>
              {media.isEpisodeSeries ? (
                <>
                  <strong>The Divine Speech Series:</strong> Select any of the {episodeTotal} episodes from the episode list, or pop out a movable floating window to listen while reading the Qur&apos;an.
                </>
              ) : totalParts > 1 ? (
                <>
                  <strong>Verse-Synced Audio Parts:</strong> Audio is divided into{" "}
                  <strong>{totalParts} parts</strong> by Ayah range and stays accessible in a compact bottom bar as you scroll down the Surah.
                </>
              ) : (
                <>
                  <strong>Authentic Lecture Series:</strong> Listen to the audio lecture while scrolling through any verse, or open the video in split-screen / PiP.
                </>
              )}
            </span>
          </div>

          {!media.isEpisodeSeries && totalParts > 1 && onJumpToAyah && typeof currentPart?.startAyah === "number" && (
            <button
              type="button"
              onClick={() => onJumpToAyah(currentPart.startAyah!)}
              className="text-accent hover:underline font-semibold cursor-pointer shrink-0"
            >
              Go to {currentPart.rangeLabel} ↓
            </button>
          )}
        </div>
      </div>

      {/* =========================================================================
          FULL LECTURE PARTS DIRECTORY (For Audio-Only Series like Dr. Farhat Hashmi)
          ========================================================================= */}
      {scholarId === "farhat" && totalParts > 1 && (
        <div className="w-full my-4 rounded-2xl border border-border bg-card/80 p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-border pb-2.5">
            <div>
              <h4 className="text-xs sm:text-sm font-bold text-foreground">
                All Lecture Parts — Surah {surahName} ({totalParts} Lessons)
              </h4>
              <p className="text-[11px] text-muted-foreground">
                Select any lesson below to listen directly by Ayah range
              </p>
            </div>
            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-accent/10 border border-accent/25 text-accent">
              Part {selectedPartIndex + 1} Active
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[460px] overflow-y-auto custom-scrollbar pr-1">
            {media.audioParts.map((part, idx) => {
              const isSelected = idx === selectedPartIndex;
              return (
                <button
                  key={`dir-${part.filename}`}
                  type="button"
                  onClick={() => selectPart(idx, true)}
                  className={cn(
                    "flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border text-left transition-all cursor-pointer",
                    isSelected
                      ? "bg-accent/10 border-accent text-foreground shadow-sm"
                      : "bg-card border-border hover:border-accent/40 hover:bg-muted/50 text-foreground"
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={cn(
                        "size-7 rounded-lg flex items-center justify-center text-xs font-bold shrink-0",
                        isSelected
                          ? "bg-accent text-accent-foreground"
                          : "bg-muted text-muted-foreground"
                      )}
                    >
                      {isSelected && isPlaying ? <Pause size={12} /> : idx + 1}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{part.shortLabel}</div>
                      {part.rangeLabel && (
                        <div className="text-[11px] text-muted-foreground truncate">
                          {part.rangeLabel}
                        </div>
                      )}
                    </div>
                  </div>
                  <span
                    className={cn(
                      "text-[10px] font-semibold px-2 py-0.5 rounded-md shrink-0",
                      isSelected
                        ? "bg-accent text-accent-foreground"
                        : "bg-muted text-muted-foreground"
                    )}
                  >
                    {isSelected && isPlaying ? "Playing" : "Play"}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* =========================================================================
          PERSISTENT STICKY BOTTOM LECTURE BAR (Visible when user scrolls down to e.g. Ayah 50)
          ========================================================================= */}
      {showFloatingMiniBar && (
        <div className="fixed z-40 bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] left-3 right-3 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-[min(88vw,580px)] rounded-2xl border border-border bg-card/95 backdrop-blur-md shadow-xl overflow-hidden animate-in fade-in duration-200">
          {/* Thin Interactive Progress Strip at Top */}
          <div className="relative w-full h-1.5 bg-muted">
            <div
              className="h-full bg-accent transition-all duration-150"
              style={{ width: `${Math.round(progressRatio * 100)}%` }}
            />
            <input
              type="range"
              min={0}
              max={duration || 100}
              value={currentTime}
              onChange={handleSeek}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              aria-label="Seek lecture audio"
            />
          </div>

          <div className="px-3 py-2 flex items-center justify-between gap-2.5">
            {/* Left: Scholar + Part & Ayah Info */}
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className="relative size-9 rounded-xl overflow-hidden border border-accent/30 shrink-0 bg-accent/10">
                <Image
                  src={media.portraitUrl}
                  alt={media.scholarName}
                  fill
                  className="object-cover"
                  sizes="36px"
                  unoptimized
                />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-xs font-bold text-foreground truncate">
                  <span className="truncate">
                    {totalParts > 1
                      ? `Part ${selectedPartIndex + 1}/${totalParts}${
                          currentPart?.rangeLabel ? ` • ${currentPart.rangeLabel}` : ""
                        }`
                      : `${media.scholarName}${currentPart?.rangeLabel ? ` • ${currentPart.rangeLabel}` : ""}`}
                  </span>
                </div>

                <div className="flex items-center gap-2 text-[10px] text-muted-foreground truncate">
                  <span className="font-mono">
                    {formatTime(currentTime)} / {duration ? formatTime(duration) : "--:--"}
                  </span>

                  {showMismatchSwitch ? (
                    <button
                      type="button"
                      onClick={() => selectPart(matchedPartIndex, true)}
                      className="text-accent font-semibold hover:underline truncate cursor-pointer"
                    >
                      • Switch to {media.audioParts[matchedPartIndex].shortLabel} (
                      {media.audioParts[matchedPartIndex].rangeLabel?.replace("Ayah ", "")})
                    </button>
                  ) : estimatedSeekTime !== null && Math.abs(currentTime - estimatedSeekTime) > 30 ? (
                    <button
                      type="button"
                      onClick={seekToEstimatedAyah}
                      className="text-accent font-semibold hover:underline truncate cursor-pointer"
                    >
                      • ~Ayah {activeAyah} ({formatTime(estimatedSeekTime)})
                    </button>
                  ) : isNearPartEnd && nextPart ? (
                    <span className="text-accent truncate">• Next: {nextPart.shortLabel}</span>
                  ) : null}
                </div>
              </div>
            </div>

            {/* Right: Transport Controls */}
            <div className="flex items-center gap-1 shrink-0">
              {totalParts > 1 && (
                <button
                  type="button"
                  onClick={() => selectPart(selectedPartIndex - 1, isPlaying)}
                  disabled={selectedPartIndex <= 0}
                  className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                  title="Previous Part"
                >
                  <SkipBack size={13} />
                </button>
              )}

              <button
                type="button"
                onClick={togglePlay}
                disabled={isLoadingAudio}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-accent text-accent-foreground font-bold text-xs shadow-sm hover:bg-accent/90 transition-colors cursor-pointer"
                title={isPlaying ? "Pause Lecture" : "Play Lecture"}
              >
                {isLoadingAudio ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : isPlaying ? (
                  <Pause size={13} />
                ) : (
                  <Play size={13} className="fill-current" />
                )}
                <span className="hidden xs:inline">
                  {isPlaying ? "Pause" : totalParts > 1 ? `Part ${selectedPartIndex + 1}` : "Play"}
                </span>
              </button>

              {totalParts > 1 && (
                <button
                  type="button"
                  onClick={() => selectPart(selectedPartIndex + 1, isPlaying)}
                  disabled={selectedPartIndex >= totalParts - 1}
                  className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                  title="Next Part"
                >
                  <SkipForward size={13} />
                </button>
              )}

              <button
                type="button"
                onClick={cycleSpeed}
                className="hidden sm:inline-flex px-1.5 py-1 rounded-lg hover:bg-muted text-[10px] font-mono font-semibold text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                title="Playback Speed"
              >
                {playbackRate}x
              </button>

              <button
                type="button"
                onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
                className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                title="Scroll up to full Lecture Card"
              >
                <ArrowUp size={13} />
              </button>

              {!isPlaying && (
                <button
                  type="button"
                  onClick={() => setMiniBarDismissed(true)}
                  className="p-1 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                  title="Hide bar"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
