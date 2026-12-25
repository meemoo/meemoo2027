// A worker from a self-contained function, so a node stays a single file:
//   const worker = workerFrom(() => { self.onmessage = (e) => …; });
// The function can't use anything from outside itself. Pass library functions
// as `parts`: their source is included, and `run` gets them as its arguments,
// since a build may rename them.
export function workerFrom(run, ...parts) {
  const names = parts.map((part) => part.name);
  const source = `${parts.map(String).join('\n')}\n(${run})(${names});`;
  const url = URL.createObjectURL(new Blob([source], {type: 'text/javascript'}));
  const worker = new Worker(url);
  URL.revokeObjectURL(url);
  return worker;
}

// A worker for one image at a time. While it is busy run() only notes that
// there is newer work, and it takes what is newest when it is done.
//   job() returns the message, {imageData, …}, or nothing
//   done(data) gets the worker's answer
export function imageWorker({run, parts = [], job, done}) {
  let worker = null;
  let busy = false;
  let again = false;
  const next = () => {
    if (busy) {
      again = true;
      return;
    }
    again = false;
    const message = job();
    if (!message) return;
    if (!worker) {
      worker = workerFrom(run, ...parts);
      worker.onmessage = ({data}) => {
        busy = false;
        done(data);
        if (again) next();
      };
    }
    busy = true;
    worker.postMessage(message, [message.imageData.data.buffer]);
  };
  return {
    run: next,
    // Returns true if work was cut short
    stop() {
      const cut = busy;
      worker?.terminate();
      worker = null;
      busy = again = false;
      return cut;
    },
  };
}
