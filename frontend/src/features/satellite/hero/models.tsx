/*
 * Ilustrativni modeli satelitov. Mere so v poljubnih enotah prizora in niso v merilu;
 * vsak model mora biti le prepoznaven (ISS: dolg nosilec in pari velikih kril, Hubble: valj
 * z odprtim pokrovom in dvema kriloma, Starlink: ploscato telo z eno veliko plosco,
 * Tiangong: moduli v obliki crke T).
 */
import type { ReactElement } from "react";
import type { ModelKind } from "../modelKind";
import { BlanketWing, Box, Cylinder, Dish, Group, SolarDrum, SolarPanel, SolarWing } from "./parts";

const HALF_PI = Math.PI / 2;

function Iss() {
  // Krila so pari "odej" na stirih mestih vzdolz nosilca, nagnjena kot pri pravih (beta gimbal).
  const wingX = [-2.05, -1.5, 1.5, 2.05];
  return (
    <Group scale={0.92}>
      {/* Glavni nosilec (Integrated Truss Structure). */}
      <Box size={[4.5, 0.13, 0.15]} finish="truss" />
      <Box size={[4.5, 0.02, 0.2]} finish="dark" position={[0, 0.075, 0]} />
      {wingX.map((x) => (
        <Group key={x} position={[x, 0, 0]} rotation={[x > 0 ? 0.35 : -0.35, 0, 0]}>
          <BlanketWing length={1.5} blanketWidth={0.2} position={[0, 0, 0.08]} />
          <BlanketWing length={1.5} blanketWidth={0.2} position={[0, 0, -0.08]} rotation={[0, Math.PI, 0]} />
        </Group>
      ))}
      {/* Radiatorji: bele plosce, obesene pod nosilcem. */}
      {[-0.8, 0.8].map((x) => (
        <Group key={x} position={[x, -0.48, 0.05]}>
          {[-0.18, 0, 0.18].map((offset) => (
            <Box key={offset} size={[0.16, 0.78, 0.012]} finish="radiator" position={[offset, 0, 0]} />
          ))}
        </Group>
      ))}
      {/* Tlacni moduli vzdolz osi Z pod sredino nosilca. */}
      <Group position={[0, -0.2, 0]}>
        <Cylinder radius={0.14} length={0.36} axis="z" finish="white" />
        <Cylinder radius={0.15} length={0.62} axis="z" finish="white" position={[0, 0, 0.5]} />
        <Cylinder radius={0.13} length={0.32} axis="z" finish="white" position={[0, 0, 0.96]} />
        <Cylinder radius={0.14} length={0.5} axis="x" finish="white" position={[0.36, 0, 0.96]} />
        <Cylinder radius={0.16} length={0.62} axis="x" finish="white" position={[-0.42, 0, 0.96]} />
        <Cylinder radius={0.14} length={0.62} axis="z" finish="foil" position={[0, 0, -0.5]} />
        <Cylinder radius={0.15} length={0.78} axis="z" finish="foil" position={[0, 0, -1.2]} />
        <Cylinder radius={0.09} length={0.22} axis="z" finish="silver" position={[0, 0, -1.68]} />
        {/* Manjsi krili ruskega segmenta (Zvezda). */}
        <SolarWing panels={2} panelWidth={0.22} panelLength={0.42} position={[0.15, 0, -1.25]} rotation={[0, HALF_PI, 0]} />
        <SolarWing panels={2} panelWidth={0.22} panelLength={0.42} position={[-0.15, 0, -1.25]} rotation={[0, -HALF_PI, 0]} />
      </Group>
    </Group>
  );
}

function Tiangong() {
  return (
    <Group scale={1} position={[0.45, 0, 0]}>
      {/* Jedrni modul Tianhe vzdolz X in vozlisce na sprednjem koncu. */}
      <Cylinder radius={0.22} length={1.5} axis="x" finish="white" position={[-0.75, 0, 0]} />
      <Cylinder radius={0.27} length={0.5} axis="x" finish="foil" position={[-1.2, 0, 0]} />
      <mesh position={[0.1, 0, 0]}>
        <sphereGeometry args={[0.26, 28, 20]} />
        <meshStandardMaterial color="#e4e8ee" metalness={0.15} roughness={0.55} />
      </mesh>
      {/* Laboratorijska modula Wentian in Mengtian tvorita precko crke T. */}
      {[1, -1].map((side) => (
        <Group key={side} position={[0.1, 0, side * 0.95]}>
          <Cylinder radius={0.21} length={1.45} axis="z" finish="white" />
          <Cylinder radius={0.24} length={0.3} axis="z" finish="foil" position={[0, 0, side * 0.45]} />
          {/* Veliki krili na koncu vsakega modula, vzporedni z jedrnim modulom. */}
          <SolarWing panels={3} panelWidth={0.34} panelLength={0.36} position={[0, 0, side * 0.62]} rotation={[0, HALF_PI, 0]} />
          <SolarWing panels={3} panelWidth={0.34} panelLength={0.36} position={[0, 0, side * 0.62]} rotation={[0, -HALF_PI, 0]} />
        </Group>
      ))}
      {/* Manjsi krili jedrnega modula. */}
      <SolarWing panels={2} panelWidth={0.2} panelLength={0.32} position={[-1.1, 0, 0.2]} />
      <SolarWing panels={2} panelWidth={0.2} panelLength={0.32} position={[-1.1, 0, -0.2]} rotation={[0, Math.PI, 0]} />
      {/* Prikljucena tovorna ladja na zadnjem koncu. */}
      <Cylinder radius={0.17} length={0.42} axis="x" finish="white" position={[-1.68, 0, 0]} />
    </Group>
  );
}

function Hubble() {
  return (
    <Group scale={1.05} position={[0.1, 0, 0]}>
      {/* Optika (glavni valj), zadnji del z instrumenti in sencnik spredaj. */}
      <Cylinder radius={0.31} length={1.3} axis="x" finish="foil" position={[0.15, 0, 0]} />
      <Cylinder radius={0.35} length={0.85} axis="x" finish="silver" position={[-0.92, 0, 0]} />
      {[-1.2, -0.92, -0.64].map((x) => (
        <Cylinder key={x} radius={0.355} length={0.025} axis="x" finish="dark" position={[x, 0, 0]} />
      ))}
      <Cylinder radius={0.31} length={0.36} axis="x" finish="foil" position={[0.98, 0, 0]} />
      {/* Odprtina teleskopa (temna) in odprt pokrov, pritrjen na zgornjem robu. */}
      <Cylinder radius={0.29} length={0.01} axis="x" finish="black" position={[1.165, 0, 0]} />
      <Group position={[1.17, 0.31, 0]} rotation={[0, 0, 1.95]}>
        <Cylinder radius={0.31} length={0.025} axis="x" finish="silver" position={[0, -0.31, 0]} />
      </Group>
      {/* Krili ob strani: dolgi stranici vzporedni s teleskopom. */}
      {[1, -1].map((side) => (
        <Group key={side} position={[-0.25, 0, side * 0.36]} rotation={[side * 0.15, 0, 0]}>
          <Cylinder radius={0.012} length={0.3} axis="z" finish="truss" position={[0, 0, side * 0.15]} />
          <SolarPanel width={1.35} length={0.4} position={[0, 0, side * 0.52]} />
        </Group>
      ))}
      {/* Anteni z visokim ojacanjem na drogovih zgoraj in spodaj. */}
      <Cylinder radius={0.01} length={0.42} finish="truss" position={[-0.4, 0.5, 0]} />
      <Dish radius={0.13} position={[-0.4, 0.72, 0]} rotation={[Math.PI, 0, 0]} />
      <Cylinder radius={0.01} length={0.42} finish="truss" position={[-0.4, -0.5, 0]} />
      <Dish radius={0.13} position={[-0.4, -0.72, 0]} />
    </Group>
  );
}

function Starlink() {
  return (
    <Group scale={1.25} position={[-1.6, 0, 0]}>
      {/* Ploscato telo s stirimi faznimi antenami na zgornji strani. */}
      <Box size={[0.95, 0.09, 0.6]} finish="dark" />
      {[-0.27, 0.27].map((x) =>
        [-0.15, 0.15].map((z) => <Box key={`${x}${z}`} size={[0.38, 0.02, 0.24]} finish="silver" position={[x, 0.055, z]} />),
      )}
      {/* Ena velika soncna plosca, iztegnjena z enega konca in nagnjena proti Soncu. */}
      <Cylinder radius={0.02} length={0.3} axis="x" finish="truss" position={[0.6, 0, 0]} />
      <SolarPanel width={2.7} length={0.6} position={[2.1, 0, 0]} rotation={[0.55, 0, 0]} />
    </Group>
  );
}

function OneWeb() {
  return (
    <Group scale={1}>
      <Box size={[0.55, 0.7, 0.55]} finish="white" />
      <Box size={[0.56, 0.06, 0.56]} finish="gold" position={[0, 0.38, 0]} />
      <Dish radius={0.12} position={[0, -0.36, 0]} />
      <SolarWing panels={2} panelWidth={0.48} panelLength={0.6} position={[0, 0.1, 0.28]} rotation={[0.3, 0, 0]} />
      <SolarWing panels={2} panelWidth={0.48} panelLength={0.6} position={[0, 0.1, -0.28]} rotation={[-0.3, Math.PI, 0]} />
    </Group>
  );
}

function Navigation() {
  return (
    <Group scale={0.9}>
      <Box size={[0.7, 0.7, 0.7]} finish="gold" />
      {/* Plosca z navigacijskimi antenami, obrnjena proti Zemlji (-Y). */}
      <Box size={[0.6, 0.04, 0.6]} finish="white" position={[0, -0.37, 0]} />
      {Array.from({ length: 10 }, (_, index) => {
        const angle = (index / 10) * Math.PI * 2;
        return (
          <Cylinder
            key={index}
            radius={0.035}
            length={0.16}
            finish="white"
            position={[Math.cos(angle) * 0.2, -0.46, Math.sin(angle) * 0.2]}
          />
        );
      })}
      <SolarWing panels={2} panelWidth={0.55} panelLength={0.75} start={0.4} position={[0, 0, 0.35]} />
      <SolarWing panels={2} panelWidth={0.55} panelLength={0.75} start={0.4} position={[0, 0, -0.35]} rotation={[0, Math.PI, 0]} />
    </Group>
  );
}

function GeoComsat() {
  return (
    <Group scale={0.78}>
      <Box size={[0.85, 1.0, 0.85]} finish="gold" />
      <Box size={[0.86, 0.1, 0.86]} finish="white" position={[0, 0.5, 0]} />
      {/* Veliki anteni ob straneh in manjsa na vrhu, usmerjene proti Zemlji. */}
      <Dish radius={0.55} position={[0.75, 0.1, 0]} rotation={[0, 0, 1.1]} />
      <Dish radius={0.55} position={[-0.75, 0.1, 0]} rotation={[0, 0, -1.1]} />
      <Dish radius={0.22} position={[0, 0.75, 0.15]} rotation={[0.4, 0, 0]} />
      <SolarWing panels={3} panelWidth={0.6} panelLength={0.68} start={0.3} position={[0, 0, 0.43]} />
      <SolarWing panels={3} panelWidth={0.6} panelLength={0.68} start={0.3} position={[0, 0, -0.43]} rotation={[0, Math.PI, 0]} />
    </Group>
  );
}

function EarthObservation() {
  return (
    <Group scale={1.05} position={[0.25, 0, 0]}>
      <Box size={[1.2, 0.5, 0.5]} finish="foil" />
      <Box size={[0.4, 0.52, 0.52]} finish="gold" position={[-0.45, 0, 0]} />
      {/* Instrument (kamera) obrnjen proti Zemlji in manjsa antena. */}
      <Cylinder radius={0.13} length={0.3} finish="dark" position={[0.25, -0.38, 0]} />
      <Cylinder radius={0.1} length={0.02} finish="black" position={[0.25, -0.54, 0]} />
      <Dish radius={0.1} position={[0.55, -0.3, 0.15]} />
      {/* Eno samo krilo na eni strani, kot pri vecini satelitov za opazovanje Zemlje. */}
      <SolarWing panels={3} panelWidth={0.55} panelLength={0.5} position={[-0.3, 0.1, 0.25]} rotation={[0.45, 0, 0]} />
    </Group>
  );
}

function Iridium() {
  return (
    <Group scale={0.95}>
      {/* Telo v obliki tristrane prizme. */}
      <Cylinder radius={0.38} length={1.25} segments={3} finish="foil" />
      {/* Tri ploscate glavne antene ob stranicah. */}
      {[0, 1, 2].map((index) => {
        const angle = (index / 3) * Math.PI * 2 + Math.PI / 3;
        return (
          <Box
            key={index}
            size={[0.32, 0.9, 0.03]}
            finish="white"
            position={[Math.sin(angle) * 0.24, -0.05, Math.cos(angle) * 0.24]}
            rotation={[0, angle, 0]}
          />
        );
      })}
      <SolarWing panels={2} panelWidth={0.36} panelLength={0.55} position={[0, 0.55, 0.15]} rotation={[0.2, HALF_PI, 0]} />
      <SolarWing panels={2} panelWidth={0.36} panelLength={0.55} position={[0, 0.55, -0.15]} rotation={[-0.2, -HALF_PI, 0]} />
    </Group>
  );
}

function CubeSat() {
  return (
    <Group scale={1.05} rotation={[0, 0, 0.25]}>
      {/* Ogrodje 3U (10 x 10 x 30 cm), stranice prekrite s celicami. */}
      <Box size={[0.36, 1.0, 0.36]} finish="silver" />
      {[0, HALF_PI, Math.PI, -HALF_PI].map((angle) => (
        <Group key={angle} rotation={[0, angle, 0]}>
          <SolarPanel width={0.3} length={0.95} position={[0, 0, 0.182]} rotation={[HALF_PI, 0, 0]} />
        </Group>
      ))}
      {/* Stiri razprte plosce na vrhu in tanka antena. */}
      {[0, HALF_PI, Math.PI, -HALF_PI].map((angle) => (
        <Group key={angle} position={[0, 0.5, 0]} rotation={[0, angle, 0]}>
          <SolarPanel width={0.32} length={0.9} position={[0, 0, 0.62]} rotation={[-0.35, 0, 0]} />
        </Group>
      ))}
      <Cylinder radius={0.006} length={0.7} finish="truss" position={[0.12, -0.85, 0.12]} />
    </Group>
  );
}

function GenericA() {
  return (
    <Group scale={0.95}>
      <Box size={[0.7, 0.7, 0.7]} finish="gold" />
      <Dish radius={0.28} position={[0, 0.62, 0]} rotation={[Math.PI, 0, 0]} />
      <Cylinder radius={0.02} length={0.25} finish="truss" position={[0, 0.45, 0]} />
      <SolarWing panels={2} panelWidth={0.5} panelLength={0.6} position={[0, 0, 0.35]} />
      <SolarWing panels={2} panelWidth={0.5} panelLength={0.6} position={[0, 0, -0.35]} rotation={[0, Math.PI, 0]} />
    </Group>
  );
}

function GenericB() {
  return (
    <Group scale={1.15}>
      {/* Satelit, stabiliziran z vrtenjem: sestkotni boben s celicami in jarbol z anteno. */}
      <SolarDrum radius={0.45} length={0.75} sides={6} />
      <Cylinder radius={0.45} length={0.03} segments={6} finish="foil" position={[0, 0.39, 0]} />
      <Cylinder radius={0.45} length={0.03} segments={6} finish="foil" position={[0, -0.39, 0]} />
      <Cylinder radius={0.05} length={0.5} finish="silver" position={[0, 0.65, 0]} />
      <Dish radius={0.2} position={[0, 0.92, 0]} rotation={[Math.PI, 0, 0]} />
      <Cylinder radius={0.09} length={0.2} radiusEnd={0.16} finish="dark" position={[0, -0.5, 0]} />
    </Group>
  );
}

function GenericC() {
  return (
    <Group scale={1} position={[0.4, 0, 0]}>
      <Box size={[0.55, 0.5, 0.8]} finish="white" />
      <Box size={[0.56, 0.12, 0.81]} finish="gold" position={[0, -0.2, 0]} />
      <SolarWing panels={3} panelWidth={0.5} panelLength={0.5} position={[-0.28, 0, 0]} rotation={[0.3, -HALF_PI, 0]} />
      {/* Dolg drog z magnetometrom, da merilnik ni moten od elektronike satelita. */}
      <Cylinder radius={0.01} length={1.0} axis="x" finish="truss" position={[0.78, 0.15, 0]} />
      <Box size={[0.08, 0.08, 0.08]} finish="dark" position={[1.3, 0.15, 0]} />
      <Dish radius={0.15} position={[0, -0.45, 0.2]} />
    </Group>
  );
}

export const MODELS: Record<ModelKind, () => ReactElement> = {
  iss: Iss,
  tiangong: Tiangong,
  hubble: Hubble,
  starlink: Starlink,
  oneweb: OneWeb,
  navigation: Navigation,
  "geo-comsat": GeoComsat,
  "earth-observation": EarthObservation,
  iridium: Iridium,
  cubesat: CubeSat,
  "generic-a": GenericA,
  "generic-b": GenericB,
  "generic-c": GenericC,
};
