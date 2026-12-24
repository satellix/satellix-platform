/*
 * Nekaj sto okrasnih satelitov, ki neprestano krozijo okoli Zemlje.
 *
 * Vsi so ena sama geometrija tock (THREE.Points): en klic risanja namesto stotin mrez.
 * Polozaje racunamo v vsaki slicici v isti Float32Array, brez novih objektov.
 * Niso klikljivi in nimajo oznak; so le ozadje, ki pokaze, kako "polno" je nebo.
 */
import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Points, ShaderMaterial } from "three";
import { createDummyConstellation, writeOrbitPosition, type OrbitClass } from "./orbits";
import { satellitePointsFragmentShader, satellitePointsVertexShader } from "./shaders";

/**
 * Barve po vrsti orbite, da se lupine locijo: nizke modre (ne bele, da jih ne zamenjamo
 * z zvezdami), srednje zelene, GEO jantarne.
 */
const CLASS_COLORS: Record<OrbitClass, string> = {
  leo: "#8fd3ff",
  meo: "#8ef0b6",
  geo: "#ffd48a",
};

export function DummySatellites() {
  const pixelRatio = useThree((state) => state.viewport.dpr);
  const orbits = useMemo(() => createDummyConstellation(), []);

  const points = useMemo(() => {
    const positions = new Float32Array(orbits.length * 3);
    const colors = new Float32Array(orbits.length * 3);
    const color = new Color();
    orbits.forEach((orbit, index) => {
      writeOrbitPosition(orbit, 0, positions, index * 3);
      // Barvo v linearni prostor (Color.set to naredi samodejno), ker sencilnik racuna linearno.
      color.set(CLASS_COLORS[orbit.orbitClass]);
      colors.set([color.r, color.g, color.b], index * 3);
    });

    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(positions, 3));
    geometry.setAttribute("color", new BufferAttribute(colors, 3));
    // Krogla, ki zajame vse satelite; three.js po njej presodi, ali je objekt v vidnem polju.
    geometry.computeBoundingSphere();

    const material = new ShaderMaterial({
      vertexShader: satellitePointsVertexShader,
      fragmentShader: satellitePointsFragmentShader,
      uniforms: { uSize: { value: 8 }, uPixelRatio: { value: 1 } },
      transparent: true,
      depthWrite: false,
      // Prekrivajoci se sateliti se sestejejo v svetlejso piko, kot pri pravi svetlobi.
      blending: AdditiveBlending,
    });
    return new Points(geometry, material);
  }, [orbits]);

  useEffect(() => {
    const uniform = points.material.uniforms.uPixelRatio;
    if (uniform !== undefined) {
      uniform.value = pixelRatio;
    }
  }, [points, pixelRatio]);

  useEffect(
    () => () => {
      points.geometry.dispose();
      points.material.dispose();
    },
    [points],
  );

  useFrame((state) => {
    const attribute = points.geometry.getAttribute("position") as BufferAttribute;
    const positions = attribute.array as Float32Array;
    const time = state.clock.elapsedTime;
    for (let index = 0; index < orbits.length; index++) {
      writeOrbitPosition(orbits[index]!, time, positions, index * 3);
    }
    // three.js mora vedeti, da so se podatki spremenili, sicer jih ne poslje znova na GPU.
    attribute.needsUpdate = true;
  });

  return <primitive object={points} />;
}
