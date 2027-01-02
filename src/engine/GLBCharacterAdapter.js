import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createSculptedGodCharacter } from './HeroCharacterFactory.js';

/**
 * SUMMONER — Phase 3: GLBCharacterAdapter (Pro Mixamo / Quaternius / Sketchfab .glb Loader)
 *
 * Lets you drop ANY real sculpted 3D humanoid `.glb` model (e.g., `public/models/god.glb`)
 * into the game with:
 * - Automatic height normalization (1.85m hero scale)
 * - Automatic bone discovery (Head, Neck, Spine2/Chest, RightHand, LeftHand) for Look-Up IK & weapons
 * - Smooth AnimationMixer crossFadeTo(clipName, 0.15)
 * - Safe automatic fallback to `createSculptedGodCharacter()` if the `.glb` is missing,
 *   so your build NEVER crashes.
 */

const _loader = new GLTFLoader();

function findBoneByPatterns(root, patterns) {
  let found = null;
  root.traverse((obj) => {
    if (found) return;
    if (obj.isBone || obj.type === 'Bone' || obj.type === 'Object3D') {
      const n = (obj.name || '').toLowerCase();
      for (const pat of patterns) {
        if (n.includes(pat)) {
          found = obj;
          return;
        }
      }
    }
  });
  return found;
}

/**
 * Load a `.glb` character model or gracefully fall back to the sculpted procedural GOD hero.
 * @param {string} url Path to `.glb` file (e.g. '/models/god.glb')
 * @param {number} targetHeight Desired world height in meters (default 1.85)
 */
export async function loadHeroOrFallback(url = '/models/god.glb', targetHeight = 1.85) {
  try {
    const gltf = await _loader.loadAsync(url);
    const model = gltf.scene;

    // 1. Normalize scale to targetHeight and align feet to y = 0
    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    box.getSize(size);
    if (size.y > 0.01) {
      const scale = targetHeight / size.y;
      model.scale.setScalar(scale);
      box.setFromObject(model);
      model.position.y -= box.min.y;
    }

    model.traverse((node) => {
      if (node.isMesh) {
        node.castShadow = true;
        node.receiveShadow = true;
      }
    });

    // 2. Auto-map standard Mixamo / ReadyPlayerMe / VRM / Blender bone names
    const bones = {
      hips: findBoneByPatterns(model, ['hips', 'pelvis']),
      chest: findBoneByPatterns(model, ['spine2', 'upperchest', 'chest', 'spine1']),
      torso: findBoneByPatterns(model, ['spine1', 'spine', 'chest']),
      neck: findBoneByPatterns(model, ['neck']),
      head: findBoneByPatterns(model, ['head']),
      rightHandSocket: findBoneByPatterns(model, ['righthand', 'hand_r', 'hand.r']),
      leftHandSocket: findBoneByPatterns(model, ['lefthand', 'hand_l', 'hand.l'])
    };

    // 2b. Discover glTF morph targets for live blinking & combat expressions on god.glb
    const morphTargets = [];
    model.traverse((node) => {
      if (node.isMesh && node.morphTargetDictionary && node.morphTargetInfluences) {
        morphTargets.push(node);
      }
    });
    const faceController = {
      expression: 'neutral',
      hasMorphs: morphTargets.length > 0,
      _blinkTimer: 2.2 + Math.random() * 2.4,
      _blinkProg: 0,
      _blinking: false,
      _weights: { mouth_open: 0, brow_angry: 0, smile: 0 },
      setExpression(expr) {
        this.expression = expr || 'neutral';
      },
      _applyMorph(name, val) {
        for (let i = 0; i < morphTargets.length; i++) {
          const m = morphTargets[i];
          const idx = m.morphTargetDictionary[name];
          if (idx !== undefined) m.morphTargetInfluences[idx] = val;
        }
      },
      update(dt) {
        if (!this.hasMorphs) return;
        const cdt = Math.min(Math.max(dt, 0), 0.05);
        // Natural randomized eye blink (~0.16s full close/open)
        let blinkVal = 0;
        if (!this._blinking) {
          this._blinkTimer -= cdt;
          if (this._blinkTimer <= 0) {
            this._blinking = true;
            this._blinkProg = 0;
          }
        } else {
          this._blinkProg += cdt * 12.0;
          if (this._blinkProg >= 2.0) {
            this._blinking = false;
            this._blinkProg = 0;
            this._blinkTimer = 2.4 + Math.random() * 3.0;
          } else {
            blinkVal = 1.0 - Math.abs(1.0 - this._blinkProg);
          }
        }
        // Expression targets
        const tMouth = this.expression === 'ultimate' ? 0.85 : this.expression === 'hurt' ? 0.55 : 0.0;
        const tAngry = (this.expression === 'focus' || this.expression === 'ultimate') ? 0.82 : this.expression === 'hurt' ? 0.45 : 0.0;
        const tSmile = this.expression === 'victory' ? 0.88 : this.expression === 'neutral' ? 0.18 : 0.0;
        const k = 1.0 - Math.exp(-10.0 * cdt);
        this._weights.mouth_open += (tMouth - this._weights.mouth_open) * k;
        this._weights.brow_angry += (tAngry - this._weights.brow_angry) * k;
        this._weights.smile += (tSmile - this._weights.smile) * k;

        this._applyMorph('blink_L', blinkVal);
        this._applyMorph('blink_R', blinkVal);
        this._applyMorph('mouth_open', this._weights.mouth_open);
        this._applyMorph('brow_angry', this._weights.brow_angry);
        this._applyMorph('smile', this._weights.smile);
      }
    };

    // 3. Setup AnimationMixer + smooth cross-fade controller
    const mixer = new THREE.AnimationMixer(model);
    const actions = new Map();
    for (const clip of gltf.animations || []) {
      actions.set(clip.name.toLowerCase(), mixer.clipAction(clip));
    }

    let activeAction = null;
    const playAnimation = (nameQuery, fadeSec = 0.15) => {
      const q = nameQuery.toLowerCase();
      let next = actions.get(q);
      if (!next) {
        for (const [k, act] of actions.entries()) {
          if (k.includes(q)) {
            next = act;
            break;
          }
        }
      }
      if (!next || next === activeAction) return;
      next.reset().play();
      if (activeAction) {
        activeAction.crossFadeTo(next, fadeSec, true);
      }
      activeAction = next;
    };

    return {
      isGLB: true,
      root: model,
      bones,
      mixer,
      faceController,
      playAnimation,
      update(dt) {
        mixer.update(dt);
        faceController.update(dt);
      }
    };
  } catch (_err) {
    // Graceful zero-crash fallback to our sculpted anime GOD character
    const fallback = createSculptedGodCharacter();
    return {
      isGLB: false,
      root: fallback.root,
      bones: fallback.bones,
      capeAnchor: fallback.capeAnchor,
      faceController: fallback.faceController,
      playAnimation() {},
      update(dt) {
        fallback.faceController.update(dt);
      }
    };
  }
}
