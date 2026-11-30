// A muscle's motor units (after Fuglevand, Winter & Patla 1993).
//
// The motor neuron pool's output (0..1) is the excitation reaching every
// unit. Units have thresholds spread exponentially, so many small units are
// recruited first and a few large ones last (the size principle). Above
// threshold a unit fires faster with more excitation, up to a peak rate,
// with jittered intervals. Each spike adds a twitch: its size and speed
// differ per unit (small units: weak, slow twitches; large: strong, fast).
// The muscle's activation is the sum of all twitches, so how fast force
// rises and falls is not a typed-in time constant but follows from twitch
// times and firing rates. The EMG is the sum of every unit's action
// potential as an electrode on the muscle would pick it up.

const RR = 30; // range of recruitment thresholds
const RP = 100; // range of twitch forces
const MFR = 8; // Hz, rate at recruitment
const GAIN = 1; // Hz per unit of excitation
const PFR1 = 45; // Hz, peak rate of the first unit
const PFRD = 15; // Hz, how much lower the last unit's peak is
const CV = 0.18; // variability of firing intervals
const E_MAX = RR + (PFR1 - PFRD - MFR) / GAIN;
const MUAP = [0.35, 1, 0.2, -0.9, -0.55, -0.15];
const MUAP_LEN = MUAP.length;

// Fuglevand's force-rate nonlinearity: above about 0.4 twitches per
// contraction time, more spikes add less force
function rateGain(T, f) {
  const r = T * f;
  if (r <= 0.4) return 1;
  const ref = (1 - Math.exp(-2 * 0.4 ** 3)) / 0.4;
  return (1 - Math.exp(-2 * r ** 3)) / r / ref;
}

export class MotorPool {
  constructor(def, rng, dt, n = 60) {
    this.n = n;
    this.dt = dt;
    this.rng = rng;
    // slow muscles (soleus) have slow twitches all through
    const TL = 0.06 + 0.04 * def.slow;
    const RT = 3 - 1.6 * def.slow;
    const c = Math.log(RP) / Math.log(RT);
    this.rte = new Float64Array(n);
    this.pfr = new Float64Array(n);
    this.P = new Float64Array(n);
    this.T = new Float64Array(n);
    this.dec = new Float64Array(n);
    this.dtT = new Float64Array(n);
    this.next = new Float64Array(n).fill(Infinity);
    this.x1 = new Float64Array(n);
    this.x2 = new Float64Array(n);
    this.amp = new Float64Array(n);
    this.pol = new Float64Array(n);
    this.spikes = new Uint32Array(n); // spike count (for the page)
    let fmax = 0;
    for (let i = 0; i < n; i++) {
      const x = n > 1 ? i / (n - 1) : 0;
      this.rte[i] = Math.exp(Math.log(RR) * x) * (1 + 0.04 * rng.normal());
      this.pfr[i] = PFR1 - (PFRD * (this.rte[i] - 1)) / (RR - 1);
      this.P[i] = Math.exp(Math.log(RP) * x);
      this.T[i] = TL * (1 / this.P[i]) ** (1 / c);
      this.dec[i] = Math.exp(-dt / this.T[i]);
      this.dtT[i] = dt / this.T[i];
      // mean force at peak rate: P e g f T
      fmax += this.P[i] * Math.E * rateGain(this.T[i], this.pfr[i]) * this.pfr[i] * this.T[i];
      // action potential size grows with unit size; random sign and shape
      this.amp[i] = Math.sqrt(this.P[i]) * (0.8 + 0.4 * rng.float());
      this.pol[i] = rng.float() < 0.5 ? -1 : 1;
    }
    this.fmax = fmax;
    // EMG normalized so steady maximal excitation gives a mean rectified
    // value near 1
    let ampSum = 0;
    for (let i = 0; i < n; i++) ampSum += this.amp[i] * this.pfr[i];
    this.emgScale = 1 / (ampSum * dt * MUAP.reduce((s, v) => s + Math.abs(v), 0));
    this.buf = new Float64Array(MUAP_LEN);
    this.head = 0;
    this.drive = 0;
    this.act = 0;
    this.raw = 0; // raw EMG sample
    this.env = 0; // rectified, smoothed EMG
    this.envTau = 0.02;
    this.recruited = 0;
    // Lab: curare blocks the junction between nerve and muscle. The motor
    // neurons still fire (the nerve's own recording, the ENG, still shows
    // every burst) but no twitch follows.
    this.blocked = false;
  }

  // advance one step; drive is the pool's output, 0..1
  step(t, drive) {
    const { n, dt, rng } = this;
    this.drive = drive;
    const E = drive * E_MAX;
    const twitch = !this.blocked;
    let force = 0;
    let recruited = 0;
    const tEnd = t + dt;
    for (let i = 0; i < n; i++) {
      // twitch dynamics (exact for a critically damped pair of first-order
      // stages: response to one spike is (t/T) e^(1 - t/T))
      const x1 = this.x1[i];
      this.x2[i] = this.dec[i] * (this.x2[i] + this.dtT[i] * x1);
      this.x1[i] = this.dec[i] * x1;
      if (E >= this.rte[i]) {
        recruited++;
        let f = MFR + GAIN * (E - this.rte[i]);
        if (f > this.pfr[i]) f = this.pfr[i];
        if (this.next[i] === Infinity) this.next[i] = t + rng.float() * Math.min(0.012, 1 / f);
        while (this.next[i] < tEnd) {
          if (twitch) this.x1[i] += rateGain(this.T[i], f);
          this.spikes[i]++;
          // its action potential, into the electrode's next samples
          const a = this.amp[i] * this.pol[i] * this.emgScale;
          for (let k = 0; k < MUAP_LEN; k++) this.buf[(this.head + k) % MUAP_LEN] += a * MUAP[k];
          let isi = (1 / f) * (1 + CV * rng.normal());
          if (isi < 0.3 / f) isi = 0.3 / f;
          this.next[i] += isi;
        }
      } else this.next[i] = Infinity;
      force += this.P[i] * this.x2[i];
    }
    this.recruited = recruited;
    // the twitch shape peaks at 1/e of the stage output: scale by e
    this.act = Math.min(1.2, (force * Math.E) / this.fmax);
    this.raw = this.buf[this.head];
    this.buf[this.head] = 0;
    this.head = (this.head + 1) % MUAP_LEN;
    this.env += (Math.abs(this.raw) - this.env) * (dt / this.envTau);
    return this.act;
  }
}
