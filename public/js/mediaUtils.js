// Draw synthetic notebook handwriting for quick testing
export function renderSampleHandwritingImage(lines, jitter, tiltDeg) {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 420;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Warm paper base and soft camera shadow
  ctx.fillStyle = '#FCFBF7';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  grad.addColorStop(0, 'rgba(200, 195, 185, 0.14)');
  grad.addColorStop(0.5, 'rgba(255, 255, 255, 0)');
  grad.addColorStop(1, 'rgba(180, 175, 165, 0.16)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1.2;
  for (let y = 90; y <= 370; y += 72) {
    ctx.beginPath();
    ctx.moveTo(40, y);
    ctx.lineTo(canvas.width - 40, y);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(239, 68, 68, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(86, 24);
  ctx.lineTo(86, canvas.height - 24);
  ctx.stroke();

  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((tiltDeg * Math.PI) / 180);
  ctx.translate(-canvas.width / 2, -canvas.height / 2);

  ctx.fillStyle = '#1E293B';
  lines.forEach((line, lineIdx) => {
    const baseY = 84 + lineIdx * 72;
    let cursorX = 112;
    const words = line.split(' ');
    words.forEach((word, wIdx) => {
      for (let c = 0; c < word.length; c++) {
        const seed = (lineIdx * 31 + wIdx * 17 + c * 13) % 19;
        const sizeDelta = ((seed - 9) / 9) * jitter * 8;
        const yOffset = ((seed % 7) - 3) * jitter * 4.5;
        const charTilt = ((seed % 5) - 2) * jitter * 0.08;

        ctx.save();
        ctx.translate(cursorX, baseY + yOffset);
        ctx.rotate(charTilt);
        ctx.font = `500 ${Math.round(31 + sizeDelta)}px "Comic Sans MS", "Segoe Print", cursive, sans-serif`;
        ctx.fillText(word[c], 0, 0);
        const w = ctx.measureText(word[c]).width;
        cursorX += w + Math.max(1, jitter * ((seed % 4) * 3.2));
        ctx.restore();
      }
      const spaceSeed = (lineIdx * 11 + wIdx * 23) % 10;
      cursorX += 16 + jitter * (spaceSeed * 3.6);
    });
  });

  ctx.restore();
  return canvas.toDataURL('image/png');
}

// Clean photo on canvas and measure spacing
export async function preprocessHandwritingImage(sourceDataUrl, options = {}) {
  const rotationDeg = options.rotationDeg ?? 0;
  const contrast = options.contrast ?? 1.35;

  const img = await new Promise((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode handwriting image'));
    el.src = sourceDataUrl;
  });

  const maxDim = 960;
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const width = Math.max(120, Math.round(img.width * scale));
  const height = Math.max(80, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.rotate((rotationDeg * Math.PI) / 180);
  ctx.drawImage(img, -width / 2, -height / 2, width, height);
  ctx.restore();

  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;
  const colInkCounts = new Array(width).fill(0);
  const rowInkCounts = new Array(height).fill(0);

  // Convert to grayscale and boost ink contrast
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      const contrasted = Math.max(0, Math.min(255, (lum - 145) * contrast + 145));
      const cleanVal = contrasted > 195 ? 255 : contrasted;
      data[idx] = cleanVal;
      data[idx + 1] = cleanVal;
      data[idx + 2] = cleanVal;

      if (cleanVal < 145) {
        colInkCounts[x]++;
        rowInkCounts[y]++;
      }
    }
  }

  ctx.putImageData(imageData, 0, 0);

  // Measure gap variance between letter columns
  const gaps = [];
  let currentGap = 0;
  let seenInk = false;
  for (let x = 0; x < width; x++) {
    if (colInkCounts[x] > 2) {
      if (seenInk && currentGap > 2 && currentGap < 80) gaps.push(currentGap);
      currentGap = 0;
      seenInk = true;
    } else if (seenInk) {
      currentGap++;
    }
  }

  let spacingIrregularity = 22;
  if (gaps.length >= 4) {
    const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    const variance = gaps.reduce((acc, g) => acc + Math.pow(g - mean, 2), 0) / gaps.length;
    const cv = mean > 0 ? Math.sqrt(variance) / mean : 0;
    spacingIrregularity = Math.min(95, Math.max(12, Math.round(cv * 75)));
  }

  // Measure line height spread across text rows
  const lineHeights = [];
  let activeBand = 0;
  // Convert to grayscale and boost ink contrast
  for (let y = 0; y < height; y++) {
    if (rowInkCounts[y] > width * 0.015) {
      activeBand++;
    } else if (activeBand > 3) {
      lineHeights.push(activeBand);
      activeBand = 0;
    } else {
      activeBand = 0;
    }
  }

  let letterSizeVariance = 24;
  if (lineHeights.length >= 2) {
    const meanH = lineHeights.reduce((a, b) => a + b, 0) / lineHeights.length;
    const varH = lineHeights.reduce((acc, h) => acc + Math.pow(h - meanH, 2), 0) / lineHeights.length;
    const cvH = meanH > 0 ? Math.sqrt(varH) / meanH : 0;
    letterSizeVariance = Math.min(95, Math.max(15, Math.round(cvH * 110 + 18)));
  }

  return {
    cleanedDataUrl: canvas.toDataURL('image/png'),
    width,
    height,
    spacingIrregularity,
    letterSizeVariance,
    estimatedLines: Math.max(1, lineHeights.length),
  };
}

// Decode audio clip for noise floor and pauses
export async function analyzeAudioBlob(blob) {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const buffer = await blob.arrayBuffer();
    const audioBuffer = await ctx.decodeAudioData(buffer);
    const channelData = audioBuffer.getChannelData(0);
    const sampleRate = audioBuffer.sampleRate;
    const durationSec = Math.max(1, Math.round(audioBuffer.duration));

    // Split audio into 100ms RMS energy frames
    const frameSize = Math.max(1, Math.floor(sampleRate * 0.1));
    const frameRms = [];
    for (let i = 0; i < channelData.length; i += frameSize) {
      let sumSq = 0;
      const end = Math.min(channelData.length, i + frameSize);
      for (let j = i; j < end; j++) sumSq += channelData[j] * channelData[j];
      frameRms.push(Math.sqrt(sumSq / Math.max(1, end - i)));
    }

    // Estimate ambient noise from quietest frames
    const sorted = [...frameRms].sort((a, b) => a - b);
    const floorRms = sorted[Math.floor(sorted.length * 0.15)] || 0.005;
    const noiseFloorDb = Math.round(20 * Math.log10(Math.max(floorRms, 0.0001)));

    // Count silent gaps of 1.2s or more
    const speechThreshold = Math.max(0.018, floorRms * 2.5);
    let silentFrames = 0;
    let longPauseCount = 0;
    let longestPauseFrames = 0;
    let startedSpeaking = false;

    for (const rms of frameRms) {
      if (rms >= speechThreshold) {
        if (startedSpeaking && silentFrames >= 12) longPauseCount++;
        longestPauseFrames = Math.max(longestPauseFrames, silentFrames);
        silentFrames = 0;
        startedSpeaking = true;
      } else if (startedSpeaking) {
        silentFrames++;
      }
    }

    const bars = 64;
    const step = Math.max(1, Math.floor(frameRms.length / bars));
    const maxRms = Math.max(...frameRms, 0.05);
    const waveformPeaks = [];
    for (let b = 0; b < bars; b++) {
      const slice = frameRms.slice(b * step, (b + 1) * step);
      const peak = slice.length ? Math.max(...slice) : 0;
      waveformPeaks.push(Math.min(1, +(peak / maxRms).toFixed(2)));
    }

    return {
      durationSec,
      longPauseCount,
      longestPauseSec: +(longestPauseFrames * 0.1).toFixed(1),
      noiseFloorDb,
      waveformPeaks,
    };
  } finally {
    await ctx.close();
  }
}

// Build and download plain-language PDF report
export function downloadScreeningPdf(report) {
  const JsPdfCtor = window.jspdf && window.jspdf.jsPDF;
  // Fall back to print dialog if jspdf missing
  if (!JsPdfCtor) {
    window.print();
    return;
  }

  const doc = new JsPdfCtor({ unit: 'pt', format: 'a4' });
  const margin = 44;
  const pageWidth = doc.internal.pageSize.getWidth();
  const maxWidth = pageWidth - margin * 2;
  let y = 48;

  const ensureSpace = (needed) => {
    if (y + needed > 780) {
      doc.addPage();
      y = 48;
    }
  };

  doc.setFillColor(15, 118, 110);
  doc.rect(0, 0, pageWidth, 76, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text('LexiScreen — Screening Summary Report', margin, 36);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(
    'Early dyslexia screening aid (not a diagnosis) | Privacy-first: raw media deleted',
    margin,
    56
  );

  y = 102;
  doc.setTextColor(30, 41, 59);
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, maxWidth, 64, 6, 6, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`Student: ${report.childName} (${report.studentCode})`, margin + 12, y + 22);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(
    `Age: ${report.ageYears} yrs   |   Grade: ${report.grade} (${report.classSection})   |   Language: ${report.language === 'hi' ? 'Hindi' : 'English'}`,
    margin + 12,
    y + 40
  );
  doc.text(
    `Screened: ${new Date(report.createdAt).toLocaleString()}   |   Report ID: ${report.id}`,
    margin + 12,
    y + 54
  );

  y += 84;
  const badgeColor =
    report.riskLevel === 'HIGH'
      ? [190, 18, 60]
      : report.riskLevel === 'MODERATE'
      ? [180, 83, 9]
      : [15, 118, 110];

  doc.setDrawColor(...badgeColor);
  doc.setLineWidth(1.5);
  doc.roundedRect(margin, y, maxWidth, 74, 6, 6, 'S');
  doc.setTextColor(...badgeColor);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(
    `Indicator Level: ${report.riskLevel}  (Composite Score: ${report.totalScore}/100 | ${report.flaggedSignalCount} of 6 signals flagged)`,
    margin + 12,
    y + 22
  );
  doc.setTextColor(51, 65, 85);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  const summaryLines = doc.splitTextToSize(report.plainSummary, maxWidth - 24);
  doc.text(summaryLines, margin + 12, y + 40);

  y += Math.max(88, 38 + summaryLines.length * 13);
  ensureSpace(120);
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Documented Signal Checklist (Multi-Signal Rule)', margin, y);
  y += 18;

  for (const sig of report.signals) {
    const exText = `Observed: ${sig.examples.join('; ')}`;
    const wrappedEx = doc.splitTextToSize(exText, maxWidth - 24);
    const blockH = 34 + wrappedEx.length * 12;
    ensureSpace(blockH + 8);

    doc.setFillColor(sig.flagged ? 255 : 248, sig.flagged ? 247 : 250, sig.flagged ? 237 : 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(margin, y, maxWidth, blockH, 4, 4, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(30, 41, 59);
    doc.text(
      `[${sig.source}] ${sig.label} — ${sig.flagged ? 'FLAGGED' : 'Clear'} (${sig.score}/${sig.maxWeight})`,
      margin + 10,
      y + 16
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(71, 85, 105);
    doc.text(wrappedEx, margin + 10, y + 32);
    y += blockH + 8;
  }

  ensureSpace(110);
  y += 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('Suggested Next Steps & Where to Start', margin, y);
  y += 16;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(51, 65, 85);
  for (const step of [...report.nextSteps, ...report.specialistGuidance]) {
    const lines = doc.splitTextToSize(`• ${step}`, maxWidth - 8);
    ensureSpace(lines.length * 13 + 6);
    doc.text(lines, margin + 4, y);
    y += lines.length * 13 + 4;
  }

  ensureSpace(80);
  y += 10;
  doc.setDrawColor(203, 213, 225);
  doc.line(margin, y, pageWidth - margin, y);
  y += 16;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('Privacy Receipt & Important Limitations', margin, y);
  y += 14;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  const disclaimer = doc.splitTextToSize(
    `Raw handwriting photo and audio recording deleted at ${new Date(
      report.deletionReceipt.deletedAt
    ).toLocaleString()}. Only numeric scores and pattern summaries are stored. LexiScreen is a prototype screening aid built on documented rules; it is not clinically validated and cannot confirm or rule out dyslexia.`,
    maxWidth
  );
  doc.text(disclaimer, margin, y);

  const safeName = String(report.studentCode || 'student').replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`LexiScreen_${safeName}_${report.riskLevel || 'REPORT'}.pdf`);
}
