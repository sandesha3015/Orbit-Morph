import * as THREE from 'three';
import { FontLoader } from 'https://unpkg.com/three@0.160.0/examples/jsm/loaders/FontLoader.js';
import { TextGeometry } from 'https://unpkg.com/three@0.160.0/examples/jsm/geometries/TextGeometry.js';


// configuration
const COUNT = 10000;
let currentShape = 'none';
// Using a Vector3 to track X, Y, and Z for the "Zoom" effect in a single variable, making it easier to manage and lerp in the animation loop.
const targetPos = new THREE.Vector3(0, 0, 0);

//  SETUP THREE.JS
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
const renderer = new THREE.WebGLRenderer({ 
    canvas: document.querySelector('.output_canvas'), 
    antialias: true,
    alpha: true 
});
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
camera.position.z = 30;

const geometry = new THREE.BufferGeometry();
const posArray = new Float32Array(COUNT * 3);
for (let i = 0; i < COUNT * 3; i++) posArray[i] = (Math.random() - 0.5) * 60;

geometry.setAttribute('position', new THREE.BufferAttribute(posArray, 3));

const material = new THREE.PointsMaterial({
    size: 0.12,
    color: 0x00ffff,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true // This makes points smaller as they get farther from the camera, enhancing the 3D effect
});

const points = new THREE.Points(geometry, material);
scene.add(points);

// 2. SHAPE GENERATORS
const getHeart = () => {
    const arr = new Float32Array(COUNT * 3);
    for (let i = 0; i < COUNT; i++) {
        const t = Math.random() * Math.PI * 2;
        arr[i*3] = 16 * Math.pow(Math.sin(t), 3) * 0.5;
        arr[i*3+1] = (13 * Math.cos(t) - 5 * Math.cos(2*t) - 2 * Math.cos(3*t) - Math.cos(4*t)) * 0.5;
        arr[i*3+2] = (Math.random() - 0.5) * 2;
    }
    return arr;
};

const getSaturn = () => {
    const arr = new Float32Array(COUNT * 3);
    for (let i = 0; i < COUNT; i++) {
        const i3 = i * 3;
        if (i < COUNT * 0.5) {
            const u = Math.random(), v = Math.random();
            const theta = 2 * Math.PI * u, phi = Math.acos(2 * v - 1);
            arr[i3] = 5 * Math.sin(phi) * Math.cos(theta);
            arr[i3+1] = 5 * Math.sin(phi) * Math.sin(theta);
            arr[i3+2] = 5 * Math.cos(phi);
        } else {
            const angle = Math.random() * Math.PI * 2;
            const radius = 8 + Math.random() * 4;
            arr[i3] = Math.cos(angle) * radius;
            arr[i3+1] = (Math.random() - 0.5) * 0.5;
            arr[i3+2] = Math.sin(angle) * radius;
        }
    }
    return arr;
};

const getFlower = () => {
    const arr = new Float32Array(COUNT * 3);
    for (let i = 0; i < COUNT; i++) {
        const t = Math.random() * Math.PI * 2;
        const r = 9 * Math.cos(5 * t);
        arr[i*3] = r * Math.cos(t);
        arr[i*3+1] = r * Math.sin(t);
        arr[i*3+2] = (Math.random() - 0.5) * 2;
    }
    return arr;
};

// 3. CORE INTERACTION & ZOOM
function morphTo(shapeFunc, hexColor) {
    const target = shapeFunc();
    gsap.to(points.geometry.attributes.position.array, {
        endArray: target,
        duration: 1.5,
        ease: "expo.out",
        onUpdate: () => points.geometry.attributes.position.needsUpdate = true
    });
    gsap.to(material.color, {
        r: ((hexColor >> 16) & 255) / 255,
        g: ((hexColor >> 8) & 255) / 255,
        b: (hexColor & 255) / 255,
        duration: 1
    });
}

function onResults(results) {
    if (!results.multiHandLandmarks || results.multiHandLandmarks.length === 0) return;
    
    const hand = results.multiHandLandmarks[0];
    
    // Position Mapping (X and Y)
    const wrist = hand[0];
    targetPos.x = (wrist.x - 0.5) * -70; 
    targetPos.y = (wrist.y - 0.5) * -50;

    // ZOOM LOGIC (Z)
    // Calculate distance between thumb (4) and pinky (20)
    const thumb = hand[4];
    const pinky = hand[20];
    const distance = Math.sqrt(
        Math.pow(thumb.x - pinky.x, 2) + 
        Math.pow(thumb.y - pinky.y, 2)
    );

    // Map distance to Z-axis: 0.1 (closed) to 0.5 (open) 
    // This moves the particles from Z= -10 to Z= 15
    targetPos.z = (distance - 0.2) * 50;

    // Gesture Detection
    const isIndexUp = hand[8].y < hand[6].y;
    const isMiddleUp = hand[12].y < hand[10].y;
    const isRingUp = hand[16].y < hand[14].y;

    if (isIndexUp && isMiddleUp && !isRingUp && currentShape !== 'heart') {
        morphTo(getHeart, 0xff0066);
        currentShape = 'heart';
    } else if (isIndexUp && isMiddleUp && isRingUp && currentShape !== 'saturn') {
        morphTo(getSaturn, 0x00ffff);
        currentShape = 'saturn';
    } else if (!isIndexUp && !isMiddleUp && currentShape !== 'flower') {
        morphTo(getFlower, 0xffaa00);
        currentShape = 'flower';
    } 
    
}

// --- 4. ENGINE START ---
const hands = new Hands({
    locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1646424915/${file}`
});

hands.setOptions({ 
    maxNumHands: 1, 
    modelComplexity: 0, 
    minDetectionConfidence: 0.6 
});
hands.onResults(onResults);

const videoElement = document.querySelector('.input_video');
const cameraMP = new Camera(videoElement, {
    onFrame: async () => { await hands.send({image: videoElement}); },
    width: 640, height: 480 
});
cameraMP.start();

function animate() {
    requestAnimationFrame(animate);
    
    // Smooth 3D Lerp (X, Y, and Z-Zoom)
    points.position.lerp(targetPos, 0.1);
    
    // Idle rotation
    points.rotation.y += 0.005;
    points.rotation.x += 0.002;
    
    renderer.render(scene, camera);
}
animate();

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});
