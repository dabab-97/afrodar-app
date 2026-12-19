function chooseMimeType() {
  return ['audio/webm;codecs=opus','audio/webm','audio/mp4'].find(type => window.MediaRecorder?.isTypeSupported?.(type)) || '';
}
export const afrodarVoiceRecorder = {
  async start(conversationId) {
    if (!conversationId) throw new Error('افتح محادثة أولاً.');
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw new Error('التسجيل الصوتي غير مدعوم في هذا المتصفح.');
    if (!window.AfrodarMessaging?.sendMedia) throw new Error('خدمة الرسائل غير جاهزة. حدّث الصفحة.');
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    const mimeType = chooseMimeType();
    let recorder;
    try { recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined); }
    catch (error) { stream.getTracks().forEach(track => track.stop()); throw error; }
    const chunks = [];
    const startedAt = Date.now();
    recorder.ondataavailable = event => { if (event.data?.size) chunks.push(event.data); };
    recorder.start(250);
    let settled = false;
    const cleanup = () => stream.getTracks().forEach(track => track.stop());
    return {
      startedAt,
      stop() {
        if (settled) return Promise.resolve(null);
        settled = true;
        return new Promise((resolve, reject) => {
          recorder.onerror = event => { cleanup(); reject(event.error || new Error('حدث خطأ أثناء التسجيل.')); };
          recorder.onstop = async () => {
            cleanup();
            const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || 'audio/webm' });
            if (!blob.size) { resolve(null); return; }
            const ext = blob.type.includes('mp4') ? 'm4a' : 'webm';
            const file = new File([blob], 'voice-message.' + ext, { type: blob.type });
            try {
              const message = await window.AfrodarMessaging.sendMedia(conversationId, file, 'audio', Math.max(1, Math.round((Date.now() - startedAt) / 1000)));
              resolve(message);
            } catch (error) { reject(error); }
          };
          if (recorder.state === 'inactive') { cleanup(); resolve(null); }
          else recorder.stop();
        });
      },
      cancel() {
        if (settled) return;
        settled = true;
        recorder.onstop = cleanup;
        if (recorder.state !== 'inactive') recorder.stop();
        else cleanup();
      },
    };
  },
};
window.AfrodarVoiceRecorder = afrodarVoiceRecorder;
window.dispatchEvent(new CustomEvent('afrodar:voice-recorder-ready'));
