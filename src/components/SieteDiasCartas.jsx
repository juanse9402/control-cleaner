import { useState, useEffect, useMemo } from 'react';
import {
  Lock,
  MailOpen,
  Heart,
  Sparkles,
  Calendar,
  Clock,
  X,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Check,
  Volume2,
  VolumeX,
  Music
} from 'lucide-react';
import { SIETE_DIAS_CARTAS, CARTA_REGALO_NAVIDAD } from '../data/sieteDiasCartas';
import sieteDiasBanner from '../assets/siete-dias-banner.jpg';

const ALL_LETTERS = [CARTA_REGALO_NAVIDAD, ...SIETE_DIAS_CARTAS];

const READ_STORAGE_KEY = 'gina_siete_dias_read_ids';
const SOUND_STORAGE_KEY = 'gina_siete_dias_sound_on';
const PASSCODE_UNLOCKED_KEY = 'gina_siete_dias_unlocked_passcode_ids';

// Converts a YouTube / Spotify share link into an embeddable player URL
function getEmbedInfo(link) {
  if (!link || !link.trim()) return null;
  try {
    const url = new URL(link.trim());
    const host = url.hostname.replace(/^www\.|^m\.|^music\./, '');

    if (host === 'youtu.be' || host === 'youtube.com') {
      let id = null;
      if (host === 'youtu.be') id = url.pathname.slice(1).split('/')[0];
      else if (url.searchParams.get('v')) id = url.searchParams.get('v');
      else {
        const m = url.pathname.match(/\/(?:shorts|embed|live)\/([^/?]+)/);
        if (m) id = m[1];
      }
      if (!id) return null;
      const start = parseInt(url.searchParams.get('t') || '0', 10) || 0;
      return {
        type: 'youtube',
        src: `https://www.youtube.com/embed/${id}?autoplay=1&playsinline=1&loop=1&playlist=${id}&rel=0${start ? `&start=${start}` : ''}`
      };
    }

    if (host === 'open.spotify.com') {
      const m = url.pathname.match(/\/(track|album|playlist|episode)\/([^/?]+)/);
      if (!m) return null;
      return { type: 'spotify', src: `https://open.spotify.com/embed/${m[1]}/${m[2]}?utm_source=generator` };
    }
  } catch (e) {
    console.warn('Enlace de canción no válido:', link, e);
  }
  return null;
}

function getLocalTodayIso(now) {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getUnlockDateLocal(dateIso) {
  const [year, month, day] = dateIso.split('-').map(Number);
  return new Date(year, month - 1, day, 0, 0, 0, 0);
}

function isLetterUnlocked(letter, now) {
  return getLocalTodayIso(now) >= letter.dateIso;
}

function isLetterToday(letter, now) {
  return getLocalTodayIso(now) === letter.dateIso;
}

function getCountdownLabel(letter, now) {
  const unlockAt = getUnlockDateLocal(letter.dateIso);
  const diffMs = unlockAt.getTime() - now.getTime();
  if (diffMs <= 0) return 'Disponible ahora';

  const totalMinutes = Math.max(1, Math.ceil(diffMs / 60000));
  const totalHours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  const days = Math.floor(totalHours / 24);
  const remHours = totalHours % 24;

  if (days >= 2) return `Faltan ${days} días`;
  if (days === 1) {
    return remHours > 0 ? `Falta 1 día y ${remHours}h` : 'Falta 1 día';
  }
  if (totalHours > 0) return `En ${totalHours}h ${mins}m`;
  return `En ${mins} min`;
}

export default function SieteDiasCartas() {
  const [now, setNow] = useState(() => new Date());

  // DEV-ONLY one-time preview: ?previewCarta=25 (or =navidad) opens that letter once (never works in production build)
  const [previewId, setPreviewId] = useState(() => {
    if (!import.meta.env.DEV) return null;
    const param = new URLSearchParams(window.location.search).get('previewCarta');
    if (param === 'navidad' || param === 'regalo') return CARTA_REGALO_NAVIDAD.id;
    const found = SIETE_DIAS_CARTAS.find((c) => String(c.day) === param);
    return found ? found.id : null;
  });

  const canOpen = (letter) => {
    if (!letter) return false;
    if (letter.id === previewId) return true;
    if (letter.passcode) return isPasscodeUnlocked(letter);
    return isLetterUnlocked(letter, now);
  };
  const [isExpanded, setIsExpanded] = useState(true);
  const [openedLetterId, setOpenedLetterId] = useState(() => previewId);
  const [shakingId, setShakingId] = useState(null);
  const [lockedNotice, setLockedNotice] = useState('');

  // Sound preference (persisted). Default OFF for discretion until she turns it on.
  const [soundOn, setSoundOn] = useState(() => {
    try {
      return localStorage.getItem(SOUND_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(SOUND_STORAGE_KEY, String(soundOn));
    } catch {
      /* ignore */
    }
  }, [soundOn]);

  const [readIds, setReadIds] = useState(() => {
    try {
      const saved = localStorage.getItem(READ_STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.warn('Error leyendo estado de cartas:', e);
    }
    return [];
  });

  // Passcode-unlocked letters (e.g. Christmas gift letter with code)
  const [passcodeUnlockedIds, setPasscodeUnlockedIds] = useState(() => {
    try {
      const saved = localStorage.getItem(PASSCODE_UNLOCKED_KEY);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.warn('Error leyendo claves desbloqueadas:', e);
    }
    return [];
  });
  const [passcodeModalLetter, setPasscodeModalLetter] = useState(null);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [passcodeError, setPasscodeError] = useState('');
  const [passcodeShake, setPasscodeShake] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(PASSCODE_UNLOCKED_KEY, JSON.stringify(passcodeUnlockedIds));
    } catch (e) {
      console.warn('Error guardando claves desbloqueadas:', e);
    }
  }, [passcodeUnlockedIds]);

  const isPasscodeUnlocked = (letter) =>
    !!letter && (!letter.passcode || passcodeUnlockedIds.includes(letter.id));

  const isGiftReady = (letter) =>
    !!letter && (letter.passcode ? isPasscodeUnlocked(letter) : isLetterUnlocked(letter, now));

  // Remove preview param from URL so a reload does not reopen it
  useEffect(() => {
    if (previewId) {
      const url = new URL(window.location.href);
      url.searchParams.delete('previewCarta');
      window.history.replaceState({}, '', url.toString());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const closeLetter = () => {
    setOpenedLetterId(null);
    setPreviewId(null); // one-time preview: seal it again on close
  };

  const handleResealLetter = (letterId) => {
    setPasscodeUnlockedIds((prev) => prev.filter((id) => id !== letterId));
    setReadIds((prev) => prev.filter((id) => id !== letterId));
    setOpenedLetterId(null);
    setPreviewId(null);
  };

  // Refresh clock every 30s so letters unlock automatically at midnight
  useEffect(() => {
    const interval = setInterval(() => {
      setNow(new Date());
    }, 30000);
    return () => clearInterval(interval);
  }, []);

  // Persist read state
  useEffect(() => {
    try {
      localStorage.setItem(READ_STORAGE_KEY, JSON.stringify(readIds));
    } catch (e) {
      console.warn('Error guardando estado de cartas:', e);
    }
  }, [readIds]);

  const unlockedCount = useMemo(
    () => SIETE_DIAS_CARTAS.filter((c) => isLetterUnlocked(c, now)).length,
    [now]
  );

  const nextLockedLetter = useMemo(
    () => SIETE_DIAS_CARTAS.find((c) => !isLetterUnlocked(c, now)) || null,
    [now]
  );

  const openedLetter = useMemo(() => {
    if (!openedLetterId) return null;
    const found = ALL_LETTERS.find((c) => c.id === openedLetterId);
    if (!found || !canOpen(found)) return null;
    return found;
  }, [openedLetterId, now, previewId, passcodeUnlockedIds]);

  const openedIndex = useMemo(() => {
    if (!openedLetter) return -1;
    return SIETE_DIAS_CARTAS.findIndex((c) => c.id === openedLetter.id);
  }, [openedLetter]);

  const handleCardClick = (letter) => {
    if (letter.passcode && !isPasscodeUnlocked(letter)) {
      setLockedNotice('');
      setPasscodeInput('');
      setPasscodeError('');
      setPasscodeModalLetter(letter);
      return;
    }

    if (!letter.passcode && !isLetterUnlocked(letter, now)) {
      setShakingId(letter.id);
      const countdown = getCountdownLabel(letter, now);
      setLockedNotice(
        `🔒 «${letter.title}» está sellada con cariño. Se habilitará el ${letter.dateLabel} a las 00:00 (${countdown.toLowerCase()}).`
      );
      setTimeout(() => setShakingId(null), 480);
      return;
    }

    setLockedNotice('');
    setOpenedLetterId(letter.id);
    if (!readIds.includes(letter.id)) {
      setReadIds((prev) => [...prev, letter.id]);
    }
  };

  const handlePasscodeSubmit = (e) => {
    e.preventDefault();
    if (!passcodeModalLetter) return;
    if (passcodeInput.trim() === passcodeModalLetter.passcode) {
      const target = passcodeModalLetter;
      setPasscodeUnlockedIds((prev) =>
        prev.includes(target.id) ? prev : [...prev, target.id]
      );
      setPasscodeModalLetter(null);
      setPasscodeInput('');
      setPasscodeError('');
      setOpenedLetterId(target.id);
      if (!readIds.includes(target.id)) {
        setReadIds((prev) => [...prev, target.id]);
      }
    } else {
      setPasscodeError('Esa no es la clave. Vuelve a intentarlo.');
      setPasscodeShake(true);
      setTimeout(() => setPasscodeShake(false), 480);
    }
  };

  const handleNavigate = (delta) => {
    if (openedIndex < 0) return;
    const target = SIETE_DIAS_CARTAS[openedIndex + delta];
    if (!target || !isLetterUnlocked(target, now)) return;
    setOpenedLetterId(target.id);
    if (!readIds.includes(target.id)) {
      setReadIds((prev) => [...prev, target.id]);
    }
  };

  const prevLetter = openedIndex > 0 ? SIETE_DIAS_CARTAS[openedIndex - 1] : null;
  const nextLetter =
    openedIndex >= 0 && openedIndex < SIETE_DIAS_CARTAS.length - 1
      ? SIETE_DIAS_CARTAS[openedIndex + 1]
      : null;

  return (
    <div className="bg-gradient-to-br from-rose-50 via-amber-50/70 to-orange-50/80 p-4 sm:p-5 rounded-3xl shadow-sm border border-rose-200/80 space-y-4 relative overflow-hidden">
      {/* Subtle decorative glow */}
      <div className="pointer-events-none absolute -top-12 -right-12 w-36 h-36 rounded-full bg-rose-200/35 blur-2xl" />
      <div className="pointer-events-none absolute -bottom-12 -left-12 w-36 h-36 rounded-full bg-amber-200/35 blur-2xl" />

      {/* Section Header Banner (image includes the title) */}
      <div className="relative z-10 rounded-2xl overflow-hidden shadow-md border border-rose-200/80">
        <img
          src={sieteDiasBanner}
          alt="Siete días, infinitas ganas de nosotros"
          className="w-full h-auto block select-none pointer-events-none"
        />

        <span className="absolute top-2 left-2 inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-white bg-black/40 backdrop-blur-md px-2 py-1 rounded-full border border-white/25">
          <Sparkles className="w-3 h-3 text-amber-300" />
          25 al 31 de diciembre
        </span>

        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          className="absolute top-2 right-2 text-xs font-bold text-white bg-black/40 hover:bg-black/60 backdrop-blur-md px-2.5 py-1.5 rounded-xl border border-white/25 transition-all flex items-center gap-1 shadow-sm active:scale-95"
          aria-expanded={isExpanded}
          aria-label="Mostrar u ocultar cartas"
        >
          <span>{unlockedCount}/7</span>
          {isExpanded ? (
            <ChevronUp className="w-3.5 h-3.5" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      <p className="relative z-10 text-[11px] text-gray-600 leading-relaxed text-center -mt-1">
        Una carta sellada para cada día. Cada sobre se abre únicamente cuando llega su fecha. 💌
      </p>

      {/* SOUND WARNING + TOGGLE */}
      <div
        className={`relative z-10 rounded-2xl p-3 border flex items-center gap-3 transition-all ${
          soundOn
            ? 'bg-amber-100/90 border-amber-300 text-amber-950'
            : 'bg-white/80 border-rose-200/80 text-gray-700'
        }`}
      >
        <div
          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
            soundOn ? 'bg-amber-500 text-white animate-pulse' : 'bg-gray-100 text-gray-500'
          }`}
        >
          {soundOn ? <Volume2 className="w-4.5 h-4.5" /> : <VolumeX className="w-4.5 h-4.5" />}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-extrabold leading-tight">
            🎵 ¡Cuidado! Las cartas tienen sonido
          </p>
          <p className="text-[10.5px] leading-snug opacity-80 mt-0.5">
            {soundOn
              ? 'La música sonará al abrir una carta. Si es tarde o estás a escondidas, ponlas en silencio.'
              : 'Modo silencio activado: las cartas se abrirán sin música. Actívalo cuando estés tranquila.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setSoundOn((prev) => !prev)}
          className={`shrink-0 text-[11px] font-extrabold px-3 py-2 rounded-xl border shadow-2xs transition-all active:scale-95 flex items-center gap-1 ${
            soundOn
              ? 'bg-white text-amber-900 border-amber-300 hover:bg-amber-50'
              : 'bg-gradient-to-r from-rose-500 to-amber-500 text-white border-transparent hover:from-rose-600 hover:to-amber-600'
          }`}
          aria-pressed={soundOn}
        >
          {soundOn ? (
            <>
              <VolumeX className="w-3.5 h-3.5" /> Silenciar
            </>
          ) : (
            <>
              <Volume2 className="w-3.5 h-3.5" /> Activar
            </>
          )}
        </button>
      </div>

      {/* Progress + Next Unlock Banner */}
      <div className="relative z-10 bg-white/75 backdrop-blur-xs border border-rose-200/70 rounded-2xl p-3 space-y-2">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-bold text-rose-900 flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-rose-500" />
            {unlockedCount === 7
              ? '¡Las 7 cartas ya están disponibles!'
              : unlockedCount === 0
              ? 'Todas las cartas esperan su día'
              : `${unlockedCount} de 7 cartas desbloqueadas`}
          </span>

          {nextLockedLetter && (
            <span className="text-[10px] font-bold text-amber-800 bg-amber-100/90 px-2 py-0.5 rounded-full border border-amber-200 flex items-center gap-1">
              <Clock className="w-3 h-3 text-amber-600" />
              Próxima: {nextLockedLetter.shortDate} · {getCountdownLabel(nextLockedLetter, now)}
            </span>
          )}
        </div>

        {/* 7-day progress bar */}
        <div className="grid grid-cols-7 gap-1.5">
          {SIETE_DIAS_CARTAS.map((carta) => {
            const unlocked = isLetterUnlocked(carta, now);
            const today = isLetterToday(carta, now);
            const isRead = readIds.includes(carta.id);
            return (
              <div
                key={carta.id}
                className={`h-1.5 rounded-full transition-all ${
                  today
                    ? 'bg-gradient-to-r from-rose-500 to-amber-500 animate-pulse'
                    : unlocked
                    ? isRead
                      ? 'bg-rose-400'
                      : 'bg-amber-400'
                    : 'bg-rose-200/60'
                }`}
                title={`${carta.dateLabel} — ${unlocked ? 'Disponible' : 'Sellada'}`}
              />
            );
          })}
        </div>
      </div>

      {/* Locked feedback notice */}
      {lockedNotice && (
        <div className="relative z-10 bg-amber-100/95 border border-amber-300 text-amber-950 text-xs p-3 rounded-2xl flex items-start justify-between gap-2 animate-in fade-in shadow-2xs">
          <p className="font-semibold leading-relaxed">{lockedNotice}</p>
          <button
            type="button"
            onClick={() => setLockedNotice('')}
            className="text-amber-700 hover:text-amber-950 p-0.5 shrink-0"
            aria-label="Cerrar aviso"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Envelopes List */}
      {isExpanded && (
        <div className="relative z-10 space-y-2.5 animate-in fade-in">
          {/* Special Christmas Gift Letter */}
          {(() => {
            const gift = CARTA_REGALO_NAVIDAD;
            const unlocked = isGiftReady(gift);
            const isRead = readIds.includes(gift.id);
            const isShaking = shakingId === gift.id;

            return (
              <button
                key={gift.id}
                type="button"
                onClick={() => handleCardClick(gift)}
                className={`w-full text-left rounded-2xl p-3.5 sm:p-4 border-2 transition-all relative overflow-hidden group cursor-pointer active:scale-[0.99] ${
                  isShaking ? 'animate-gentle-shake' : ''
                } ${
                  unlocked
                    ? 'bg-gradient-to-r from-amber-50 via-white to-rose-50 border-amber-400 shadow-md hover:shadow-lg ring-2 ring-amber-300/60'
                    : 'bg-gradient-to-r from-amber-50/80 via-white/85 to-rose-50/80 border-amber-300/90 hover:border-amber-400 shadow-xs hover:shadow-md'
                }`}
              >
                <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-red-400 via-amber-400 to-emerald-500" />
                <div className="flex items-start gap-3">
                  <div
                    className={`w-12 h-12 rounded-2xl flex flex-col items-center justify-center shrink-0 border shadow-inner transition-transform ${
                      unlocked
                        ? 'bg-gradient-to-br from-red-500 to-amber-500 text-white border-amber-300 group-hover:scale-105'
                        : 'bg-amber-100/90 text-amber-700 border-amber-200 group-hover:scale-105'
                    }`}
                  >
                    <span className="text-xl leading-none">🎁</span>
                  </div>

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="inline-block text-[9px] font-extrabold uppercase tracking-wider text-red-700 bg-red-100/90 px-2 py-0.5 rounded-full border border-red-200 mb-1">
                          {unlocked ? 'Especial Navidad' : 'Sorpresa secreta'}
                        </span>
                        <h4
                          className={`text-xs sm:text-sm font-extrabold flex items-center gap-1.5 ${
                            unlocked ? 'text-gray-900' : 'text-gray-700'
                          }`}
                        >
                          <span>{unlocked ? gift.emoji : '🔒'}</span>
                          <span className="truncate">
                            {unlocked ? gift.title : 'Carta secreta'}
                          </span>
                        </h4>
                        <span className="text-[10px] text-gray-500 font-medium">
                          {unlocked ? gift.dateLabel : 'Solo se abre con la clave'}
                        </span>
                      </div>

                      {unlocked ? (
                        isRead ? (
                          <span className="shrink-0 inline-flex items-center gap-1 text-[10px] font-bold bg-rose-100 text-rose-800 px-2.5 py-1 rounded-full border border-rose-200">
                            <Check className="w-3 h-3" />
                            Leída
                          </span>
                        ) : (
                          <span className="shrink-0 inline-flex items-center gap-1 text-[10px] font-bold bg-amber-100 text-amber-900 px-2.5 py-1 rounded-full border border-amber-300">
                            <MailOpen className="w-3 h-3" />
                            Abrir
                          </span>
                        )
                      ) : (
                        <span className="shrink-0 inline-flex items-center gap-1 text-[10px] font-bold bg-amber-100 text-amber-900 px-2.5 py-1 rounded-full border border-amber-300">
                          <Lock className="w-3 h-3 text-red-500" />
                          Con clave
                        </span>
                      )}
                    </div>

                    <div
                      className={`rounded-xl px-3 py-1.5 border ${
                        unlocked
                          ? 'bg-amber-50/85 border-amber-200 text-amber-950'
                          : 'bg-white/80 border-amber-200/70 text-stone-500 italic'
                      }`}
                    >
                      <p
                        className="text-base sm:text-[17px] leading-snug"
                        style={{ fontFamily: 'var(--font-handwriting)' }}
                      >
                        {unlocked
                          ? `«${gift.envelopeQuote}»`
                          : 'Una sorpresa guardada con cariño… solo se revela al poner la clave. ✨'}
                      </p>
                    </div>
                  </div>
                </div>
              </button>
            );
          })()}

          {SIETE_DIAS_CARTAS.map((letter) => {
            const unlocked = isLetterUnlocked(letter, now);
            const isToday = isLetterToday(letter, now);
            const isRead = readIds.includes(letter.id);
            const isShaking = shakingId === letter.id;
            const countdown = getCountdownLabel(letter, now);

            return (
              <button
                key={letter.id}
                type="button"
                onClick={() => handleCardClick(letter)}
                aria-disabled={!unlocked}
                className={`w-full text-left rounded-2xl p-3.5 sm:p-4 border transition-all relative overflow-hidden group ${
                  isShaking ? 'animate-gentle-shake' : ''
                } ${
                  unlocked
                    ? isToday
                      ? 'bg-gradient-to-r from-white via-rose-50/70 to-amber-50/80 border-rose-400 shadow-md hover:shadow-lg ring-2 ring-rose-300/60 cursor-pointer active:scale-[0.99]'
                      : 'bg-white/95 border-amber-300/90 shadow-xs hover:shadow-md hover:border-rose-300 cursor-pointer active:scale-[0.99]'
                    : 'bg-white/55 border-rose-200/70 opacity-90 hover:bg-white/70 cursor-not-allowed'
                }`}
              >
                {/* Top decorative envelope flap accent */}
                <div
                  className={`absolute top-0 left-0 right-0 h-1 ${
                    unlocked
                      ? 'bg-gradient-to-r from-rose-400 via-amber-400 to-rose-400'
                      : 'bg-gradient-to-r from-stone-200 via-rose-200/80 to-stone-200'
                  }`}
                />

                <div className="flex items-start gap-3">
                  {/* Wax seal / Date badge */}
                  <div
                    className={`w-12 h-12 rounded-2xl flex flex-col items-center justify-center shrink-0 border shadow-inner transition-transform ${
                      unlocked
                        ? 'bg-gradient-to-br from-rose-500 to-amber-500 text-white border-rose-300 group-hover:scale-105'
                        : 'bg-stone-100/90 text-stone-500 border-stone-200'
                    }`}
                  >
                    <span className="text-[10px] font-extrabold uppercase tracking-wider leading-none opacity-85">
                      DIC
                    </span>
                    <span className="text-lg font-black leading-tight">
                      {letter.day}
                    </span>
                  </div>

                  {/* Envelope info */}
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h4
                          className={`text-xs sm:text-sm font-extrabold truncate flex items-center gap-1.5 ${
                            unlocked ? 'text-gray-900' : 'text-gray-600'
                          }`}
                        >
                          <span>{letter.emoji}</span>
                          <span className="truncate">{letter.title}</span>
                        </h4>
                        <span className="text-[10px] text-gray-500 font-medium">
                          {letter.dateLabel}
                        </span>
                      </div>

                      {/* Status Pill */}
                      {unlocked ? (
                        isToday ? (
                          <span className="shrink-0 inline-flex items-center gap-1 text-[10px] font-extrabold bg-rose-500 text-white px-2.5 py-1 rounded-full shadow-xs animate-pulse">
                            <MailOpen className="w-3 h-3" />
                            ¡Hoy!
                          </span>
                        ) : isRead ? (
                          <span className="shrink-0 inline-flex items-center gap-1 text-[10px] font-bold bg-rose-100 text-rose-800 px-2.5 py-1 rounded-full border border-rose-200">
                            <Check className="w-3 h-3" />
                            Leída
                          </span>
                        ) : (
                          <span className="shrink-0 inline-flex items-center gap-1 text-[10px] font-bold bg-amber-100 text-amber-900 px-2.5 py-1 rounded-full border border-amber-300">
                            <MailOpen className="w-3 h-3" />
                            Abrir
                          </span>
                        )
                      ) : (
                        <span className="shrink-0 inline-flex items-center gap-1 text-[10px] font-bold bg-stone-100 text-stone-600 px-2.5 py-1 rounded-full border border-stone-200">
                          <Lock className="w-3 h-3 text-rose-400" />
                          {countdown}
                        </span>
                      )}
                    </div>

                    {/* Handwritten phrase on the envelope */}
                    <div
                      className={`rounded-xl px-3 py-1.5 border ${
                        unlocked
                          ? 'bg-amber-50/75 border-amber-200/80 text-amber-950'
                          : 'bg-stone-50/85 border-stone-200/70 text-stone-600'
                      }`}
                    >
                      <p
                        className="text-base sm:text-[17px] leading-snug"
                        style={{ fontFamily: 'var(--font-handwriting)' }}
                      >
                        «{letter.envelopeQuote}»
                      </p>
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* PASSCODE MODAL (for Christmas gift letter) */}
      {passcodeModalLetter && (
        <div
          className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in"
          onClick={() => setPasscodeModalLetter(null)}
        >
          <form
            onSubmit={handlePasscodeSubmit}
            onClick={(e) => e.stopPropagation()}
            className={`bg-[#fffdf8] rounded-3xl max-w-xs w-full p-6 shadow-2xl border-2 border-amber-300/90 space-y-4 text-center ${
              passcodeShake ? 'animate-gentle-shake' : ''
            }`}
          >
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-red-500 to-amber-500 text-white flex items-center justify-center mx-auto shadow-md text-2xl">
              🎁
            </div>

            <div className="space-y-1">
              <h3 className="text-base font-extrabold text-gray-900">
                Carta secreta
              </h3>
              <p className="text-xs text-gray-600">
                Introduce la clave de 4 dígitos para descubrir esta sorpresa.
              </p>
            </div>

            <input
              type="password"
              inputMode="numeric"
              autoFocus
              maxLength={4}
              value={passcodeInput}
              onChange={(e) => {
                setPasscodeInput(e.target.value.replace(/\D/g, '').slice(0, 4));
                setPasscodeError('');
              }}
              placeholder="••••"
              className="w-full p-3 bg-amber-50/70 border-2 border-amber-200 rounded-2xl text-center text-2xl tracking-[0.5em] font-bold text-rose-900 outline-none focus:ring-2 focus:ring-amber-400 focus:border-amber-400"
            />

            {passcodeError && (
              <p className="text-xs font-bold text-red-600">{passcodeError}</p>
            )}

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPasscodeModalLetter(null)}
                className="flex-1 py-2.5 rounded-xl border border-amber-200 bg-white text-gray-700 text-xs font-bold hover:bg-amber-50 transition-all"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={passcodeInput.length < 4}
                className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-red-500 to-amber-500 hover:from-red-600 hover:to-amber-600 disabled:opacity-50 text-white text-xs font-extrabold shadow-sm transition-all"
              >
                Abrir regalo
              </button>
            </div>
          </form>
        </div>
      )}

      {/* LETTER READER MODAL — Only ever renders if the letter is genuinely unlocked */}
      {openedLetter && canOpen(openedLetter) && (
        <div
          className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-5 animate-in fade-in"
          onClick={closeLetter}
        >
          <div
            className="bg-[#fffdf8] rounded-3xl max-w-md w-full max-h-[88vh] flex flex-col shadow-2xl border-2 border-amber-200/90 overflow-hidden relative"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top Letter Header */}
            <div className="bg-gradient-to-r from-rose-50 via-amber-50 to-orange-50 px-5 py-4 border-b border-amber-200/70 flex items-start justify-between gap-3 shrink-0">
              <div className="space-y-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-base">{openedLetter.emoji}</span>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700 bg-rose-100/90 px-2.5 py-0.5 rounded-full border border-rose-200">
                    {openedLetter.dateLabel}
                  </span>
                </div>
                <h3 className="text-base sm:text-lg font-extrabold text-gray-900 leading-tight">
                  {openedLetter.title}
                </h3>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {openedLetter.passcode && (
                  <button
                    type="button"
                    onClick={() => handleResealLetter(openedLetter.id)}
                    className="px-2 py-1 text-[10px] font-bold text-amber-800 bg-amber-100/80 hover:bg-amber-200/80 border border-amber-300/80 rounded-lg flex items-center gap-1 transition-colors"
                    title="Volver a sellar esta carta con su clave"
                  >
                    <Lock className="w-3 h-3" />
                    <span>Volver a sellar</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={closeLetter}
                  className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-amber-100/70 rounded-full transition-colors shrink-0"
                  aria-label="Cerrar carta"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Scrollable Stationery Content */}
            <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-4">
              <img
                src={sieteDiasBanner}
                alt="Siete días, infinitas ganas de nosotros"
                className="w-full h-auto rounded-2xl shadow-sm border border-amber-200/80 select-none"
              />

              {/* MUSIC PLAYER (only if letter has a song) */}
              {getEmbedInfo(openedLetter.songUrl) && (
                <div className="rounded-2xl border border-amber-200/80 bg-amber-50/70 p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-amber-900 flex items-center gap-1.5">
                      <Music className="w-3.5 h-3.5 text-rose-500" />
                      {soundOn ? 'Nuestra canción para esta carta' : 'Esta carta tiene canción 🎵'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSoundOn((prev) => !prev)}
                      className={`text-[11px] font-extrabold px-2.5 py-1 rounded-lg border flex items-center gap-1 transition-all active:scale-95 ${
                        soundOn
                          ? 'bg-white text-amber-900 border-amber-300'
                          : 'bg-rose-500 text-white border-rose-500'
                      }`}
                    >
                      {soundOn ? (
                        <>
                          <VolumeX className="w-3.5 h-3.5" /> Silenciar
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-3.5 h-3.5" /> Escuchar
                        </>
                      )}
                    </button>
                  </div>

                  {soundOn && (
                    <iframe
                      key={openedLetter.id}
                      src={getEmbedInfo(openedLetter.songUrl).src}
                      title={`Canción — ${openedLetter.title}`}
                      className={`w-full rounded-xl border-0 ${
                        getEmbedInfo(openedLetter.songUrl).type === 'spotify' ? 'h-[80px]' : 'aspect-video'
                      }`}
                      allow="autoplay; encrypted-media; clipboard-write; picture-in-picture"
                      loading="eager"
                    />
                  )}
                </div>
              )}

              {/* Handwritten Envelope Quote Epigraph */}
              <div className="bg-amber-50/80 border border-amber-200/80 rounded-2xl p-3.5 text-center shadow-inner">
                <p
                  className="text-xl sm:text-2xl text-rose-900 leading-snug"
                  style={{ fontFamily: 'var(--font-handwriting)' }}
                >
                  «{openedLetter.envelopeQuote}»
                </p>
              </div>

              {/* Letter Body Paragraphs */}
              <div className="space-y-3.5 font-serif text-gray-800 text-[14px] sm:text-[15px] leading-relaxed">
                {openedLetter.paragraphs.map((paragraph, index) => {
                  const isGreeting = index === 0 && paragraph.trim().endsWith(':');
                  const isClosing = index === openedLetter.paragraphs.length - 1;
                  const isBold = paragraph.startsWith('**') && paragraph.endsWith('**');
                  const content = isBold ? paragraph.slice(2, -2) : paragraph;
                  return (
                    <p
                      key={index}
                      className={
                        isGreeting
                          ? 'font-bold text-rose-900 text-base'
                          : isClosing
                          ? 'font-semibold text-rose-900 pt-2 italic text-base'
                          : isBold
                          ? 'font-bold text-rose-900 bg-rose-50/70 border border-rose-200/70 rounded-xl px-3.5 py-2.5 text-center'
                          : ''
                      }
                    >
                      {content}
                    </p>
                  );
                })}
              </div>

              {/* Wax Seal Signature Footer */}
              <div className="pt-4 border-t border-amber-200/60 flex flex-col items-center gap-1 text-center">
                <div className="w-9 h-9 rounded-full bg-gradient-to-br from-rose-500 to-amber-500 text-white flex items-center justify-center shadow-sm">
                  <Heart className="w-4 h-4 fill-white" />
                </div>
                <span
                  className="text-lg text-amber-900"
                  style={{ fontFamily: 'var(--font-handwriting)' }}
                >
                  Siete días, infinitas ganas de nosotros
                </span>
              </div>
            </div>

            {/* Bottom Navigation & Close */}
            <div className="bg-amber-50/70 px-4 py-3 border-t border-amber-200/70 flex items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                disabled={!prevLetter || !isLetterUnlocked(prevLetter, now)}
                onClick={() => handleNavigate(-1)}
                className="px-3 py-2 rounded-xl text-xs font-bold border border-amber-200 bg-white text-gray-700 hover:bg-amber-50 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 transition-all"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>{prevLetter ? `${prevLetter.day} dic` : 'Ant.'}</span>
              </button>

              <button
                type="button"
                onClick={closeLetter}
                className="flex-1 py-2 px-3 rounded-xl bg-gradient-to-r from-rose-500 to-amber-500 hover:from-rose-600 hover:to-amber-600 text-white text-xs font-extrabold shadow-sm transition-all active:scale-[0.98]"
              >
                Guardar en el corazón ♡
              </button>

              <button
                type="button"
                disabled={!nextLetter || !isLetterUnlocked(nextLetter, now)}
                onClick={() => handleNavigate(1)}
                className="px-3 py-2 rounded-xl text-xs font-bold border border-amber-200 bg-white text-gray-700 hover:bg-amber-50 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 transition-all"
              >
                {nextLetter && !isLetterUnlocked(nextLetter, now) ? (
                  <>
                    <Lock className="w-3 h-3 text-rose-400" />
                    <span>{nextLetter.day} dic</span>
                  </>
                ) : (
                  <>
                    <span>{nextLetter ? `${nextLetter.day} dic` : 'Sig.'}</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
