// Post with ClipPost: open to any site or app.
//   <script src="https://clippost-orpin.vercel.app/clippost.js"></script>
//   const { status } = await ClipPost.post({ file, caption: 'Hello', app: 'My app' });
// Call it from a click. ClipPost opens in its own window with the video and caption filled in. The person signs in
// with TikTok there, checks the preview, picks the privacy and publishes. The calling app never gets a TikTok token
// and cannot publish on its own.
(() => {
  const ORIGIN = new URL(document.currentScript.src).origin;
  /** file: Blob or Promise<Blob> (mp4/mov, max 64 MB) · caption: string or Promise<string> · account: optional TikTok username the video is meant for.
   *  Resolves to { status }: 'published' | 'draft' | 'unknown' (window closed, or the result could not be reported). */
  function post({ file, caption = '', account = '', app = '' }) {
    const w = window.open(ORIGIN + '/?handoff=1', 'clippost', 'popup,width=560,height=860');
    if (!w) return Promise.reject(new Error('The ClipPost window was blocked.'));
    const video = Promise.resolve(file);
    return new Promise((resolve, reject) => {
      const end = (fn, v) => { removeEventListener('message', onMessage); clearInterval(timer); fn(v); };
      const onMessage = async (e) => {
        if (e.origin !== ORIGIN || e.source !== w || !e.data) return;
        if (e.data.type === 'clippost:ready') {
          try { w.postMessage({ type: 'clippost:video', file: await video, caption: await caption, account, app }, ORIGIN); }
          catch (err) { w.close(); end(reject, err); }
        }
        if (e.data.type === 'clippost:result' && ['published', 'draft', 'unknown'].includes(e.data.status)) end(resolve, { status: e.data.status });
      };
      const timer = setInterval(() => { if (w.closed) end(resolve, { status: 'unknown' }); }, 700);
      addEventListener('message', onMessage);
    });
  }
  window.ClipPost = { post };
})();
