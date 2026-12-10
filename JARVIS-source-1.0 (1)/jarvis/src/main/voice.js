'use strict';
/*
 * Speech-to-text and (cloud) text-to-speech.
 * Audio is held in memory only, never written to disk, and dropped right after use.
 */
const openai = require('./providers/openai');
const { ensureOk, ProviderError } = require('./providers/stream');

const MAX_WAV_BYTES = 16000 * 2 * 120 + 44; // 2 minutes of 16 kHz mono 16-bit

function validateWav(buf) {
  if (!(buf instanceof Uint8Array) || buf.byteLength < 44 || buf.byteLength > MAX_WAV_BYTES) return false;
  const tag = String.fromCharCode(buf[0], buf[1], buf[2], buf[3]) + String.fromCharCode(buf[8], buf[9], buf[10], buf[11]);
  return tag === 'RIFFWAVE';
}

async function transcribe({ engine, wav, language, apiKey, whisperUrl, guard, model }) {
  if (!validateWav(wav)) throw new ProviderError('Invalid audio', 0, 'BAD_REQUEST');
  if (engine === 'openai') {
    if (!apiKey) throw new ProviderError('Missing OpenAI key', 0, 'NO_KEY');
    const req = openai.buildTranscribe({ apiKey, wav, language, model });
    const res = await guard.fetch(req.url, req.init, 'speech-to-text');
    await ensureOk(res, 'OpenAI STT');
    const j = await res.json();
    return String(j.text || '').trim();
  }
  if (engine === 'whisper-local') {
    // whisper.cpp "whisper-server" running on this computer.
    const fd = new FormData();
    fd.append('file', new Blob([wav], { type: 'audio/wav' }), 'speech.wav');
    fd.append('response_format', 'json');
    fd.append('temperature', '0');
    fd.append('language', language === 'he' || language === 'en' ? language : 'auto');
    const res = await guard.fetch(`${whisperUrl}/inference`, { method: 'POST', body: fd }, 'speech-to-text (local)');
    await ensureOk(res, 'Whisper (local)');
    const j = await res.json();
    return String(j.text || '').replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  throw new ProviderError('Speech recognition is off', 0, 'STT_OFF');
}

async function synthesize({ text, apiKey, voice, speed, instructions, guard, model }) {
  if (!apiKey) throw new ProviderError('Missing OpenAI key', 0, 'NO_KEY');
  const req = openai.buildSpeech({ apiKey, text, voice, speed, instructions, model });
  const res = await guard.fetch(req.url, req.init, 'text-to-speech');
  await ensureOk(res, 'OpenAI TTS');
  return new Uint8Array(await res.arrayBuffer());
}

module.exports = { transcribe, synthesize, validateWav };
