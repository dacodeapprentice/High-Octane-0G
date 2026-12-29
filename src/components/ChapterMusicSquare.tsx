import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, VolumeX } from 'lucide-react';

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

  ytApiPromise = new Promise<YTNamespace>((resolve) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      if (window.YT) resolve(window.YT);
    };
    const existing = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      document.head.appendChild(script);
    }
  });
  return ytApiPromise;
}

export function ChapterMusicSquare() {
  const playerHostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const pendingPlayRef = useRef(false);
  const pendingStartRef = useRef<number>(START_SECONDS);
  const ignorePollUntilRef = useRef(0);

  const [isPlaying, setIsPlaying] = useState(false);
  const [chapterIdx, setChapterIdx] = useState<number>(() => getChapterIndex(START_SECONDS));
  const [unavailable, setUnavailable] = useState(false);

  const chapterIdxRef = useRef(chapterIdx);
  chapterIdxRef.current = chapterIdx;

  // Poll playback timestamp to keep the displayed chapter name in sync naturally
  useEffect(() => {
    if (!isPlaying) return;
    const id = window.setInterval(() => {
      if (Date.now() < ignorePollUntilRef.current) return;
      const p = playerRef.current;
      if (!p) return;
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

  useEffect(() => {
    void loadYouTubeApi();
    return () => {
      try {
        playerRef.current?.destroy();
      } catch {
        // Ignore cleanup errors
      }
      playerRef.current = null;
    };
  }, []);

  const ensurePlayerAndPlay = async (startAt: number) => {
    if (playerRef.current) {
      playerRef.current.seekTo(startAt, true);
      playerRef.current.playVideo();
      return;
    }
    pendingPlayRef.current = true;
    pendingStartRef.current = startAt;
    const YT = await loadYouTubeApi();
    if (!playerHostRef.current || playerRef.current) return;

    playerRef.current = new YT.Player(playerHostRef.current, {
      height: 200,
      width: 200,
      videoId: VIDEO_ID,
      playerVars: {
        autoplay: 1,
        controls: 0,
        disablekb: 1,
        modestbranding: 1,
        playsinline: 1,
        rel: 0,
        start: pendingStartRef.current,
      },
      events: {
        onReady: (e) => {
          if (pendingPlayRef.current) {
            pendingPlayRef.current = false;
            e.target.seekTo(pendingStartRef.current, true);
            e.target.playVideo();
          }
        },
        onStateChange: (e) => {
          if (e.data === YT.PlayerState.PLAYING) {
            setIsPlaying(true);
            setUnavailable(false);
          } else if (e.data === YT.PlayerState.PAUSED) {
            setIsPlaying(false);
          } else if (e.data === YT.PlayerState.ENDED) {
            ignorePollUntilRef.current = Date.now() + 900;
            e.target.seekTo(0, true);
            e.target.playVideo();
            setChapterIdx(0);
          }
        },
        onError: () => {
          setIsPlaying(false);
          setUnavailable(true);
        },
      },
    });
  };

  const handleToggle = () => {
    if (isPlaying) {
      pendingPlayRef.current = false;
      playerRef.current?.pauseVideo();
      setIsPlaying(false);
    } else if (playerRef.current) {
      setIsPlaying(true);
      playerRef.current.playVideo();
    } else {
      setIsPlaying(true);
      void ensurePlayerAndPlay(pendingStartRef.current);
    }
  };

  const handleStepChapter = (delta: number) => {
    const count = VIDEO_CHAPTERS.length;
    const nextIdx = (chapterIdxRef.current + delta + count) % count;
    const targetStart = VIDEO_CHAPTERS[nextIdx].start;
    setChapterIdx(nextIdx);
    pendingStartRef.current = targetStart;
    ignorePollUntilRef.current = Date.now() + 1200;
    setUnavailable(false);
    setIsPlaying(true);

    if (playerRef.current) {
      playerRef.current.seekTo(targetStart, true);
      playerRef.current.playVideo();
    } else {
      void ensurePlayerAndPlay(targetStart);
    }
  };

  const chapterTitle = VIDEO_CHAPTERS[chapterIdx].title;

  return (
    <>
      <div
        className={`flex h-9 items-center overflow-hidden rounded-md border transition-colors ${
          isPlaying
            ? 'border-fuchsia-400/55 bg-[#0a0714]/88 text-white'
            : 'border-cyan-400/25 bg-[#070a14]/84 text-white/80'
        }`}
      >
        {/* Left: continuously looping scrolling song/chapter name + animated sound icon */}
        <div className="flex h-full items-center gap-2 px-2.5">
          <div className="w-[116px] overflow-hidden whitespace-nowrap font-display text-xs font-medium tracking-wide [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]">
            {unavailable ? (
              <span className="inline-block">Unavailable</span>
            ) : (
              <div
                key={chapterIdx}
                className="flex w-max animate-marquee items-center"
              >
                <span className="pr-8">{chapterTitle}</span>
                <span className="pr-8" aria-hidden="true">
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

        {/* Right: player controls in order — previous, pause/play, next */}
        <div className="flex h-full items-center border-l border-white/10">
          <button
            type="button"
            onClick={() => handleStepChapter(-1)}
            title="Previous chapter"
            aria-label="Previous chapter"
            className="flex h-full w-7 shrink-0 items-center justify-center text-white/70 transition-colors hover:bg-white/10 hover:text-white"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleToggle}
            title={unavailable ? 'Audio unavailable' : isPlaying ? 'Pause music' : 'Play music'}
            aria-label={isPlaying ? `Pause ${chapterTitle}` : `Play ${chapterTitle}`}
            className="flex h-full w-7 shrink-0 items-center justify-center border-x border-white/10 text-white/90 transition-colors hover:bg-white/10 hover:text-white"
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
            className="flex h-full w-7 shrink-0 items-center justify-center text-white/70 transition-colors hover:bg-white/10 hover:text-white"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Visually hidden official YouTube IFrame container */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-0 -left-[9999px] h-[200px] w-[200px] overflow-hidden opacity-0"
      >
        <div ref={playerHostRef} />
      </div>
    </>
  );
}
