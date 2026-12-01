import { importSkpWithStats } from './skp-import';

self.onmessage = (event: MessageEvent<{buffer:ArrayBuffer;fileName:string;maxObjects:number}>) => {
  try {
    const result=importSkpWithStats(event.data.buffer,event.data.fileName,event.data.maxObjects);
    self.postMessage({ok:true,result});
  } catch (error) {
    self.postMessage({ok:false,error:error instanceof Error?error.message:String(error)});
  }
};
