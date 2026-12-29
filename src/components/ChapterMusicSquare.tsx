import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Pause, Play, VolumeX, X } from 'lucide-react';

const VIDEO_ID = 'n4ztdLLs88k';
const START_SECONDS = 735;

const VIDEO_CHAPTERS = [
  { start: 0, title: 'Suspicious man' },
  { start: 219, title: 'Not this time' },
  { start: 417, title: 'Gotta go!' },
  { start: 608, title: 'Flawless machine' },
  { start: 810, title: 'It was all a lie' },
  { start: 989, title: 'Iron beat' },
  { start: 1100, title: 'Darkness conspires' },
  { start: 1306, title: 'Rusted ninja' },
  { start: 1481, title: 'Whip blaster' },
] as const;

interface YTPlayer {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  getCurrentTime: () => number;
  getPlayerState: () => number;
  destroy: () => void;
}

interface YTNamespace {
  Player: new (
    element: HTMLElement | string,
    options: {
      height: string | number;
      width: string | number;
      videoId: string;
      playerVars?: Record<string, number | string>;
      events?: {
        onReady?: (event: { target: YTPlayer }) => void;
        onStateChange?: (event: { data: number; target: YTPlayer }) => void;
        onError?: () => void;
      };
    },
  ) => YTPlayer;
  PlayerState: {
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

function getChapterIndex(seconds: number): number {
  let idx = 0;
  for (let i = 0; i < VIDEO_CHAPTERS.length; i++) {
    if (seconds >= VIDEO_CHAPTERS[i].start) {
      idx = i;
    } else {
      break;
    }
  }
  return idx;
}

let ytApiPromise: Promise<YTNamespace> | null = null;

function loadYouTubeApi(): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<YTNamespace>((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      if (window.YT?.Player) {
        resolve(window.YT);
      } else {
        ytApiPromise = null;
        reject(new Error('YouTube IFrame API failed to initialize'));
      }
    };
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]',
    );
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        ytApiPromise = null;
        reject(new Error('Could not load YouTube IFrame API'));
      };
      document.head.appendChild(script);
    }
  });
  return ytApiPromise;
}

interface ChapterMusicSquareProps {
  onPlayerOpenChange?: (open: boolean) => void;
}

export function ChapterMusicSquare({ onPlayerOpenChange }: ChapterMusicSquareProps = {}) {
  const playerHostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const playerReadyRef = useRef(false);
  const creatingRef = useRef(false);
  const mountedRef = useRef(true);
  const pendingPlayRef = useRef(false);
  const pendingStartRef = useRef<number>(START_SECONDS);
  const ignorePollUntilRef = useRef(0);

  const [playerOpen, setPlayerOpen] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [chapterIdx, setChapterIdx] = useState<number>(() => getChapterIndex(START_SECONDS));
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    onPlayerOpenChange?.(playerOpen);
  }, [playerOpen, onPlayerOpenChange]);

  const chapterIdxRef = useRef(chapterIdx);
  chapterIdxRef.current = chapterIdx;

  // Poll playback timestamp to keep the displayed chapter name in sync naturally
  useEffect(() => {
    if (!isPlaying) return;
    const id = window.setInterval(() => {
      if (Date.now() < ignorePollUntilRef.current) return;
      const p = playerRef.current;
      if (!p || !playerReadyRef.current) return;
      try {
        const t = p.getCurrentTime();
        if (Number.isFinite(t) && t >= 0) {
          const next = getChapterIndex(t);
          if (next !== chapterIdxRef.current) {
            setChapterIdx(next);
          }
        }
      } catch {
        // Ignore transient player readiness errors
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [isPlaying]);

  const destroyPlayer = () => {
    pendingPlayRef.current = false;
    playerReadyRef.current = false;
    creatingRef.current = false;
    try {
      playerRef.current?.destroy();
    } catch {
      // Ignore cleanup errors
    }
    playerRef.current = null;
  };

  useEffect(() => {
    mountedRef.current = true;
    void loadYouTubeApi().catch(() => {
      // Deferred until user interacts with playback
    });
    return () => {
      mountedRef.current = false;
      destroyPlayer();
    };
  }, []);

  // Create visible >=200x200 official YouTube embed whenever the player panel opens
  useEffect(() => {
    if (!playerOpen) {
      destroyPlayer();
      return;
    }

    let cancelled = false;
    const mountPlayer = async () => {
      if (playerRef.current || creatingRef.current) return;
      creatingRef.current = true;
      try {
        const YT = await loadYouTubeApi();
        if (cancelled || !mountedRef.current || !playerHostRef.current || playerRef.current) {
          return;
        }
        playerRef.current = new YT.Player(playerHostRef.current, {
          height: 200,
          width: 200,
          videoId: VIDEO_ID,
          playerVars: {
            // Keep autoplay off so pausing while loading always stops playback from starting
            autoplay: 0,
            controls: 1,
            disablekb: 1,
            modestbranding: 1,
            playsinline: 1,
            rel: 0,
            start: pendingStartRef.current,
          },
          events: {
            onReady: (e) => {
              if (!mountedRef.current || cancelled) return;
              playerReadyRef.current = true;
              try {
                e.target.seekTo(pendingStartRef.current, true);
                if (pendingPlayRef.current) {
                  e.target.playVideo();
                } else {
                  e.target.pauseVideo();
                  setIsPlaying(false);
                }
              } catch {
                setIsPlaying(false);
                setUnavailable(true);
              }
            },
            onStateChange: (e) => {
              if (!mountedRef.current || cancelled) return;
              if (e.data === YT.PlayerState.PLAYING) {
                if (!pendingPlayRef.current) {
                  try {
                    e.target.pauseVideo();
                  } catch {
                    // Ignore transient errors
                  }
                  setIsPlaying(false);
                  return;
                }
                setIsPlaying(true);
                setUnavailable(false);
              } else if (e.data === YT.PlayerState.PAUSED) {
                setIsPlaying(false);
              } else if (e.data === YT.PlayerState.ENDED) {
                ignorePollUntilRef.current = Date.now() + 900;
                pendingStartRef.current = 0;
                pendingPlayRef.current = true;
                setChapterIdx(0);
                try {
                  e.target.seekTo(0, true);
                  e.target.playVideo();
                } catch {
                  setIsPlaying(false);
                }
              }
            },
            onError: () => {
              if (!mountedRef.current || cancelled) return;
              pendingPlayRef.current = false;
              setIsPlaying(false);
              setUnavailable(true);
            },
          },
        });
      } catch {
        if (!cancelled && mountedRef.current) {
          pendingPlayRef.current = false;
          setIsPlaying(false);
          setUnavailable(true);
        }
      } finally {
        creatingRef.current = false;
      }
    };

    void mountPlayer();
    return () => {
      cancelled = true;
    };
  }, [playerOpen]);

  const handleToggle = () => {
    if (isPlaying) {
      pendingPlayRef.current = false;
      setIsPlaying(false);
      if (playerRef.current && playerReadyRef.current) {
        try {
          playerRef.current.pauseVideo();
        } catch {
          // Ignore transient player readiness errors
        }
      }
      return;
    }

    pendingPlayRef.current = true;
    setUnavailable(false);
    setIsPlaying(true);

    if (!playerOpen) {
      setPlayerOpen(true);
      return;
    }

    if (playerRef.current && playerReadyRef.current) {
      try {
        playerRef.current.playVideo();
      } catch {
        setIsPlaying(false);
        setUnavailable(true);
      }
    }
  };

  const handleStepChapter = (delta: number) => {
    const count = VIDEO_CHAPTERS.length;
    const nextIdx = (chapterIdxRef.current + delta + count) % count;
    const targetStart = VIDEO_CHAPTERS[nextIdx].start;
    setChapterIdx(nextIdx);
    pendingStartRef.current = targetStart;
    pendingPlayRef.current = true;
    ignorePollUntilRef.current = Date.now() + 1200;
    setUnavailable(false);
    setIsPlaying(true);

    if (!playerOpen) {
      setPlayerOpen(true);
      return;
    }

    if (playerRef.current && playerReadyRef.current) {
      try {
        playerRef.current.seekTo(targetStart, true);
        playerRef.current.playVideo();
      } catch {
        setIsPlaying(false);
        setUnavailable(true);
      }
    }
  };

  const handleClosePlayer = () => {
    pendingPlayRef.current = false;
    setIsPlaying(false);
    setPlayerOpen(false);
  };

  const chapterTitle = VIDEO_CHAPTERS[chapterIdx].title;

  return (
    <div className="fixed right-0 top-0 z-30 flex flex-col items-end opacity-30 transition-opacity duration-200 hover:opacity-100 focus-within:opacity-100">
      {/* Minimum compliant visible YouTube square (200x200px) in top-right corner */}
      {playerOpen && (
        <div className="h-[200px] w-[200px] overflow-hidden border-b border-l border-cyan-400/30 bg-black shadow-[0_10px_24px_rgba(0,0,0,0.5)]">
          <div ref={playerHostRef} className="h-[200px] w-[200px]" />
        </div>
      )}

      {/* Vertical song menu tucked flush along the complete right edge below the square */}
      <div
        className={`flex w-9 flex-col items-center overflow-hidden rounded-bl-md border-y border-l transition-colors ${
          isPlaying
            ? 'border-fuchsia-400/55 bg-[#0a0714]/88 text-white'
            : 'border-cyan-400/25 bg-[#070a14]/84 text-white/80'
        }`}
      >
        {/* Top: upright vertical continuously looping chapter name + sound indicator */}
        <div className="flex flex-col items-center gap-2 py-2.5">
          <div className="h-[144px] overflow-hidden font-display text-[11px] font-medium uppercase leading-none tracking-[0.06em] [mask-image:linear-gradient(to_bottom,transparent,black_8%,black_92%,transparent)]">
            {unavailable ? (
              <span className="inline-block [writing-mode:vertical-rl] [text-orientation:upright]">
                Unavailable
              </span>
            ) : (
              <div
                key={chapterIdx}
                className="flex h-max animate-marquee-vertical flex-col items-center whitespace-nowrap"
              >
                <span className="pb-8 [writing-mode:vertical-rl] [text-orientation:upright]">
                  {chapterTitle}
                </span>
                <span
                  className="pb-8 [writing-mode:vertical-rl] [text-orientation:upright]"
                  aria-hidden="true"
                >
                  {chapterTitle}
                </span>
              </div>
            )}
          </div>

          {isPlaying ? (
            <span className="flex h-3.5 w-3.5 shrink-0 items-end justify-between gap-[2px]" aria-hidden="true">
              <span className="w-[3px] animate-eq-1 rounded-[1px] bg-fuchsia-300" />
              <span className="w-[3px] animate-eq-2 rounded-[1px] bg-cyan-300" />
              <span className="w-[3px] animate-eq-3 rounded-[1px] bg-fuchsia-300" />
            </span>
          ) : (
            <VolumeX className="h-3.5 w-3.5 shrink-0 text-white/55" aria-hidden="true" />
          )}
        </div>

        {/* Bottom: vertical player controls — previous, pause/play, next, close */}
        <div className="flex w-full flex-col items-center border-t border-white/10">
          <button
            type="button"
            onClick={() => handleStepChapter(-1)}
            title="Previous chapter"
            aria-label="Previous chapter"
            className="flex h-8 w-full items-center justify-center text-white/70 transition-colors hover:bg-white/10 hover:text-white"
          >
            <ChevronUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleToggle}
            title={unavailable ? 'Audio unavailable' : isPlaying ? 'Pause music' : 'Play music'}
            aria-label={isPlaying ? `Pause ${chapterTitle}` : `Play ${chapterTitle}`}
            className="flex h-8 w-full items-center justify-center border-y border-white/10 text-white/90 transition-colors hover:bg-white/10 hover:text-white"
          >
            {isPlaying ? (
              <Pause className="h-3.5 w-3.5" />
            ) : (
              <Play className="h-3.5 w-3.5 translate-x-[0.5px]" />
            )}
          </button>
          <button
            type="button"
            onClick={() => handleStepChapter(1)}
            title="Next chapter"
            aria-label="Next chapter"
            className="flex h-8 w-full items-center justify-center text-white/70 transition-colors hover:bg-white/10 hover:text-white"
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
          {playerOpen && (
            <button
              type="button"
              onClick={handleClosePlayer}
              aria-label="Close music player"
              title="Close player"
              className="flex h-7 w-full items-center justify-center border-t border-white/10 text-white/60 transition-colors hover:bg-white/10 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
