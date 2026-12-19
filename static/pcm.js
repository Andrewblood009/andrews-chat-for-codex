class Microphone extends AudioWorkletProcessor {
  constructor() {
    super()
    this.data = new Int16Array(800)
    this.offset = 0
    this.peak = 0
    this.port.onmessage = () => {
      this.port.postMessage({samples:this.data.slice(0,this.offset),done:true})
      this.done = true
    }
  }
  process(inputs) {
    if (this.done) return false
    const input = inputs[0][0]
    if (!input) return true
    for (const x of input) {
      this.data[this.offset++] = Math.max(-32768, Math.min(32767, x * 32768))
      this.peak = Math.max(this.peak, Math.abs(x))
      if (this.offset === this.data.length) {
        this.port.postMessage({samples:this.data,peak:this.peak})
        this.offset = this.peak = 0
      }
    }
    return true
  }
}
registerProcessor('microphone', Microphone)
