const videoElement = document.getElementById('video');
const canvasElement = document.getElementById('output');
const canvasCtx = canvasElement.getContext('2d');
const resultText = document.getElementById("gesture-result");

let savedGestures = [];
let lastLandmarks = null;

// buffer & cooldown
let gestureHistory = [];
let currentGesture = "Tidak dikenal";
let lastSpoken = "";
let lastTime = 0;

// ====== SIMPAN GESTURE ======
function saveCurrentGesture() {
  const name = document.getElementById("gestureName").value;
  if (name && lastLandmarks) {
    savedGestures.push({ name: name, landmarks: JSON.parse(JSON.stringify(lastLandmarks)) });
    alert("Gesture '" + name + "' disimpan!");
  }
}

function compareGestures(landmarks1, landmarks2) {
  let sum = 0;
  for (let i = 0; i < landmarks1.length; i++) {
    let dx = landmarks1[i].x - landmarks2[i].x;
    let dy = landmarks1[i].y - landmarks2[i].y;
    sum += Math.sqrt(dx*dx + dy*dy);
  }
  return sum;
}

function detectGesture(currentLandmarks) {
  let bestMatch = { name: "Tidak dikenal", score: Infinity };
  savedGestures.forEach(gesture => {
    let score = compareGestures(currentLandmarks, gesture.landmarks);
    if (score < bestMatch.score) {
      bestMatch = { name: gesture.name, score: score };
    }
  });

  // kasih threshold biar ga salah2 deteksi
  return bestMatch.score < 1.5 ? bestMatch.name : "Tidak dikenal";
}

// smoothing pakai rata-rata dari 10 frame terakhir
function smoothGesture(gesture) {
  gestureHistory.push(gesture);
  if (gestureHistory.length > 10) gestureHistory.shift();

  let counts = {};
  gestureHistory.forEach(g => counts[g] = (counts[g] || 0) + 1);

  return Object.keys(counts).reduce((a, b) => counts[a] > counts[b] ? a : b);
}

function speak(text) {
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "id-ID";
  utterance.rate = 1;
  speechSynthesis.speak(utterance);
}

// ====== MEDIAPIPE HANDS ======
function onResults(results) {
  canvasCtx.save();
  canvasCtx.clearRect(0, 0, canvasElement.width, canvasElement.height);
  canvasCtx.drawImage(results.image, 0, 0, canvasElement.width, canvasElement.height);

  if (results.multiHandLandmarks) {
    results.multiHandLandmarks.forEach((landmarks) => {
      drawConnectors(canvasCtx, landmarks, HAND_CONNECTIONS,
                    {color: '#00FF00', lineWidth: 3});
      drawLandmarks(canvasCtx, landmarks, {color: '#FF0000', lineWidth: 2});

      lastLandmarks = landmarks;

      if (savedGestures.length > 0) {
        let rawGesture = detectGesture(landmarks);
        let smooth = smoothGesture(rawGesture);

        // cooldown 1 detik sebelum ganti gesture
        let now = Date.now();
        if (smooth !== currentGesture && (now - lastTime) > 1000) {
          currentGesture = smooth;
          lastTime = now;

          resultText.innerText = "Gesture terdeteksi: " + currentGesture;

          if (currentGesture !== "Tidak dikenal" && currentGesture !== lastSpoken) {
            speak(currentGesture);
            lastSpoken = currentGesture;
          }
        }
      }
    });
  }
  canvasCtx.restore();
}

const hands = new Hands({
  locateFile: (file) => {
    return `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`;
  }
});

hands.setOptions({
  maxNumHands: 1,
  modelComplexity: 1,
  minDetectionConfidence: 0.7,
  minTrackingConfidence: 0.7
});

hands.onResults(onResults);

const camera = new Camera(videoElement, {
  onFrame: async () => {
    await hands.send({image: videoElement});
  },
  width: 640,
  height: 480
});
camera.start();
