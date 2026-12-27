import { formatMinutes } from './WrappedPrimitives';
import type { WrappedSnapshot } from '../../lib/wrappedLogic';

const tr = (value: number): string => value.toLocaleString('tr-TR');

function truncate(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let value = text;
  while (value.length > 1 && ctx.measureText(`${value}…`).width > maxWidth) {
    value = value.slice(0, -1);
  }
  return `${value}…`;
}

function fillRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

/** 1080×1920 Sinevia Wrapped hikâye kartı — mat editoryal düzen, düz renk blokları. */
export function createWrappedImage(
  snapshot: WrappedSnapshot,
  scopeLabel: string,
  periodLabel: string,
): string {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const isPast = snapshot.isPast;
  const isAll = !isPast && snapshot.scope === 'all';
  const accent = isPast ? '#a78bfa' : isAll ? '#f6b73c' : '#f04452';
  const accentHi = isPast ? '#cbbaff' : isAll ? '#ffd77a' : '#ff8a93';
  const accentFg = isPast ? '#100a20' : isAll ? '#1a1205' : '#ffffff';
  const ink = '#f4f4f2';
  const muted = 'rgba(244,244,242,0.46)';
  const faint = 'rgba(244,244,242,0.30)';
  const surface = '#141418';
  const surface2 = '#1c1c22';
  const surface3 = '#25252d';
  const fontFamily = 'Archivo, "Segoe UI Emoji", "Apple Color Emoji", system-ui, sans-serif';

  // Düz mat zemin
  ctx.fillStyle = '#0b0b0e';
  ctx.fillRect(0, 0, 1080, 1920);
  ctx.textBaseline = 'alphabetic';

  // Üst marka satırı
  fillRoundRect(ctx, 72, 76, 68, 68, 20, accent);
  ctx.fillStyle = accentFg;
  ctx.font = `900 38px ${fontFamily}`;
  ctx.textAlign = 'center';
  ctx.fillText('S', 106, 124);
  ctx.textAlign = 'left';
  ctx.fillStyle = accentHi;
  ctx.font = `800 19px ${fontFamily}`;
  ctx.fillText('SINEVIA', 160, 104);
  ctx.fillStyle = ink;
  ctx.font = `900 40px ${fontFamily}`;
  ctx.fillText('WRAPPED', 160, 148);

  // Profil bloğu
  fillRoundRect(ctx, 732, 78, 276, 66, 20, surface2);
  ctx.textAlign = 'right';
  ctx.fillStyle = ink;
  ctx.font = `800 23px ${fontFamily}`;
  ctx.fillText(truncate(ctx, snapshot.profile.nickname || 'Sinevia', 232), 984, 110);
  ctx.fillStyle = accentHi;
  ctx.font = `700 16px ${fontFamily}`;
  ctx.fillText(`LVL ${snapshot.profile.level}  ·  ${tr(snapshot.profile.totalXp)} XP`, 984, 136);
  ctx.textAlign = 'left';

  // Kapsam / dönem etiketi
  const scopeText = `${scopeLabel}  ·  ${periodLabel}`.toLocaleUpperCase('tr-TR');
  ctx.font = `800 18px ${fontFamily}`;
  const pillWidth = Math.min(760, ctx.measureText(scopeText).width + 48);
  fillRoundRect(ctx, 72, 176, pillWidth, 42, 21, accent);
  ctx.fillStyle = accentFg;
  ctx.fillText(truncate(ctx, scopeText, pillWidth - 48), 96, 204);

  // Karakter / jüri kimliği
  ctx.fillStyle = accentHi;
  ctx.font = `800 19px ${fontFamily}`;
  ctx.fillText(isPast ? 'NOSTALJİ KARAKTERİN' : 'SİNEMA KARAKTERİN', 72, 264);
  ctx.fillStyle = ink;
  const personaText = `${snapshot.persona.icon}  ${snapshot.persona.title}`;
  let personaSize = 74;
  ctx.font = `900 ${personaSize}px ${fontFamily}`;
  const personaWidth = ctx.measureText(personaText).width;
  if (personaWidth > 936) {
    personaSize = Math.max(44, Math.floor((personaSize * 936) / personaWidth));
    ctx.font = `900 ${personaSize}px ${fontFamily}`;
  }
  ctx.fillText(truncate(ctx, personaText, 936), 72, 344);
  ctx.fillStyle = accentHi;
  ctx.font = `700 24px ${fontFamily}`;
  ctx.fillText(
    truncate(
      ctx,
      `${snapshot.rating.persona.label}  ·  Ortalama ${snapshot.rating.average.toFixed(1)} / 10`,
      936,
    ),
    72,
    388,
  );

  // Toplam süre: düz kapsam renkli blok
  fillRoundRect(ctx, 72, 416, 936, 236, 32, accent);
  ctx.fillStyle = accentFg;
  ctx.globalAlpha = 0.65;
  ctx.font = `800 20px ${fontFamily}`;
  ctx.fillText(isPast ? 'ÖNCEDEN SÜRE' : 'TOPLAM SÜRE', 108, 468);
  ctx.globalAlpha = 1;
  const timeText = formatMinutes(snapshot.totalMinutes);
  const timeSize = timeText.length > 11 ? 68 : timeText.length > 7 ? 80 : 88;
  ctx.font = `900 ${timeSize}px ${fontFamily}`;
  ctx.fillText(truncate(ctx, timeText, 864), 108, 572);
  ctx.globalAlpha = 0.68;
  ctx.font = `600 24px ${fontFamily}`;
  ctx.fillText(
    truncate(
      ctx,
      `${tr(snapshot.totalMinutes)} dakika  ·  ${snapshot.totalDaysDecimal} gün`,
      864,
    ),
    108,
    616,
  );
  ctx.globalAlpha = 1;

  // Üçlü istatistik şeridi
  const statW = (936 - 40) / 3;
  const statColumns = [
    {
      label: isPast ? 'ÖNCEDEN FİLM' : 'FİLM',
      value: tr(snapshot.counts.movies),
      sub: `${snapshot.counts.series} farklı dizi`,
      color: ink,
    },
    {
      label: 'BÖLÜM',
      value: tr(snapshot.counts.episodes),
      sub: `${snapshot.counts.rated} puanlı kayıt`,
      color: ink,
    },
    {
      label: 'ORTALAMA',
      value: `★ ${snapshot.rating.average.toFixed(1)}`,
      sub: snapshot.rating.persona.label,
      color: accentHi,
    },
  ];
  statColumns.forEach((col, index) => {
    const x = 72 + index * (statW + 20);
    fillRoundRect(ctx, x, 676, statW, 136, 24, surface);
    ctx.fillStyle = muted;
    ctx.font = `800 15px ${fontFamily}`;
    ctx.fillText(col.label, x + 24, 716);
    ctx.fillStyle = col.color;
    ctx.font = `900 38px ${fontFamily}`;
    ctx.fillText(truncate(ctx, col.value, statW - 48), x + 24, 766);
    ctx.fillStyle = muted;
    ctx.font = `600 15px ${fontFamily}`;
    ctx.fillText(truncate(ctx, col.sub, statW - 48), x + 24, 792);
  });

  // Sinema DNA
  fillRoundRect(ctx, 72, 836, 936, 364, 28, surface);
  ctx.fillStyle = accentHi;
  ctx.font = `800 21px ${fontFamily}`;
  ctx.fillText(isPast ? "NOSTALJİ DNA'SI" : "SİNEMA DNA'N", 104, 890);
  ctx.textAlign = 'right';
  ctx.fillStyle = faint;
  ctx.font = `800 15px ${fontFamily}`;
  ctx.fillText('İLK 4', 976, 890);
  ctx.textAlign = 'left';

  const genres = snapshot.genres.slice(0, 4);
  if (genres.length === 0) {
    ctx.fillStyle = muted;
    ctx.font = `600 22px ${fontFamily}`;
    ctx.fillText('Henüz tür verisi yok.', 104, 960);
  } else {
    const maxCount = Math.max(...genres.map((genre) => genre.count), 1);
    const totalCount = snapshot.genres.reduce((sum, genre) => sum + genre.count, 0) || 1;
    genres.forEach((genre, index) => {
      const y = 944 + index * 52;
      ctx.fillStyle = ink;
      ctx.font = `700 22px ${fontFamily}`;
      ctx.fillText(truncate(ctx, genre.name, 620), 104, y);
      ctx.textAlign = 'right';
      ctx.fillStyle = accentHi;
      ctx.font = `800 21px ${fontFamily}`;
      ctx.fillText(String(genre.count), 920, y);
      ctx.fillStyle = muted;
      ctx.font = `600 17px ${fontFamily}`;
      ctx.fillText(`%${Math.round((genre.count / totalCount) * 100)}`, 976, y);
      ctx.textAlign = 'left';

      fillRoundRect(ctx, 104, y + 14, 872, 8, 4, surface3);
      fillRoundRect(
        ctx,
        104,
        y + 14,
        Math.max(20, (genre.count / maxCount) * 872),
        8,
        4,
        accent,
      );
    });
  }
  ctx.fillStyle = muted;
  ctx.font = `600 18px ${fontFamily}`;
  ctx.fillText(
    truncate(
      ctx,
      `Yönetmen: ${snapshot.directors[0]?.name || 'Belirlenmedi'}   ·   Oyuncu: ${snapshot.actors[0]?.name || 'Belirlenmedi'}`,
      872,
    ),
    104,
    1164,
  );

  // Şeref kürsüsü / en iyi puanlananlar
  fillRoundRect(ctx, 72, 1224, 936, 560, 28, surface);
  ctx.fillStyle = accentHi;
  ctx.font = `800 21px ${fontFamily}`;
  ctx.fillText(isPast ? 'EN İYİ PUANLANANLAR' : 'ŞEREF KÜRSÜSÜ', 104, 1278);
  ctx.textAlign = 'right';
  ctx.fillStyle = faint;
  ctx.font = `800 15px ${fontFamily}`;
  ctx.fillText('İLK 3', 976, 1278);
  ctx.textAlign = 'left';

  const picks = snapshot.topPicks.slice(0, 3);
  if (picks.length === 0) {
    ctx.fillStyle = muted;
    ctx.font = `600 24px ${fontFamily}`;
    ctx.fillText('Henüz puanlanmış yapım bulunmuyor.', 104, 1390);
  } else {
    picks.forEach((pick, index) => {
      const top = 1310 + index * 124;
      fillRoundRect(ctx, 104, top, 872, 108, 20, surface2);
      fillRoundRect(ctx, 124, top + 22, 64, 64, 16, index === 0 ? accent : surface3);
      ctx.textAlign = 'center';
      ctx.fillStyle = index === 0 ? accentFg : accentHi;
      ctx.font = `900 30px ${fontFamily}`;
      ctx.fillText(String(index + 1), 156, top + 64);
      ctx.textAlign = 'left';
      ctx.fillStyle = ink;
      ctx.font = `800 30px ${fontFamily}`;
      ctx.fillText(truncate(ctx, pick.title, 560), 212, top + 54);
      ctx.fillStyle = muted;
      ctx.font = `600 16px ${fontFamily}`;
      ctx.fillText(
        truncate(ctx, `${pick.kindLabel}${pick.year ? `  ·  ${pick.year}` : ''}`, 560),
        212,
        top + 82,
      );
      ctx.textAlign = 'right';
      ctx.fillStyle = accentHi;
      ctx.font = `900 34px ${fontFamily}`;
      ctx.fillText(`★ ${pick.rating.toFixed(1)}`, 956, top + 64);
      ctx.textAlign = 'left';
    });
  }

  // Alt mini şerit
  fillRoundRect(ctx, 104, 1686, 872, 66, 18, surface2);
  const miniStats = [
    { label: 'EN UZUN SERİ', value: `${snapshot.habits.maxStreakEver} gün` },
    {
      label: 'EN YOĞUN GÜN',
      value: snapshot.habits.busiestDay.count > 0 ? `${snapshot.habits.busiestDay.count} kayıt` : '—',
    },
    snapshot.isPast
      ? {
          label: 'FİLM ORTALAMASI',
          value: snapshot.rating.ratedCount > 0 ? `★ ${snapshot.rating.movieAverage.toFixed(1)}` : '—',
        }
      : { label: 'TEKRAR İZLEME', value: `${snapshot.rewatches.total} kez` },
  ];
  miniStats.forEach((item, index) => {
    const x = 128 + index * 300;
    ctx.fillStyle = faint;
    ctx.font = `800 12px ${fontFamily}`;
    ctx.fillText(item.label, x, 1714);
    ctx.fillStyle = ink;
    ctx.font = `800 22px ${fontFamily}`;
    ctx.fillText(truncate(ctx, item.value, 252), x, 1740);
  });

  // Alt kapanış
  fillRoundRect(ctx, 72, 1822, 12, 12, 3, accent);
  ctx.fillStyle = accentHi;
  ctx.font = `800 20px ${fontFamily}`;
  ctx.fillText('SINEVIA WRAPPED', 100, 1836);
  ctx.textAlign = 'right';
  ctx.fillStyle = muted;
  ctx.font = `600 17px ${fontFamily}`;
  ctx.fillText(
    truncate(ctx, `${snapshot.profile.agentId}  ·  ${new Date().toLocaleDateString('tr-TR')}`, 600),
    1008,
    1836,
  );
  ctx.textAlign = 'left';

  return canvas.toDataURL('image/png');
}
