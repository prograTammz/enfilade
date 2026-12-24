import * as THREE from 'three/webgpu';
import { mix, normalWorld, vec3 } from 'three/tsl';

const ABOVE = new THREE.Color(0xdfe8f2);
const BELOW = new THREE.Color(0xcbb79c);
const STRENGTH = 1.2;

export const createPlainLight = (): THREE.Node<'vec3'> => mix(vec3(...BELOW.toArray()), vec3(...ABOVE.toArray()), normalWorld.y.mul(0.5).add(0.5)).mul(STRENGTH);
