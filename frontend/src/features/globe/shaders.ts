/*
 * GLSL sencilniki (shaderji) za Zemljo, oblake, atmosfero in okrasne satelite.
 *
 * Zakaj lastni sencilniki in ne MeshStandardMaterial: vgrajeni material ne zna zmesati dnevne
 * in nocne teksture vzdolz meje dan/noc. Pisemo v slogu GLSL ES 1.0 (texture2D, gl_FragColor);
 * three.js jih za WebGL2 samodejno prevede.
 *
 * Barvni prostor: dnevna in nocna tekstura sta oznaceni kot sRGB, zato ju graficna kartica ob
 * branju sama pretvori v linearni prostor. Vse racunamo linearno, na koncu pa vkljucimo
 * <tonemapping_fragment> in <colorspace_fragment>, ki barvo pretvorita nazaj v sRGB zaslona.
 * Brez tega bi bila dnevna stran pretemna.
 */

/** Skupni vertex shader za krogle (Zemlja, oblaki): poda UV, normalo in polozaj v svetu. */
export const sphereVertexShader = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vPositionWorld;

  void main() {
    vUv = uv;
    // Racunamo v svetovnih koordinatah, ker je v njih podana tudi smer Sonca. V koordinatah
    // kamere bi se meja dan/noc premikala skupaj s kamero.
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vPositionWorld = worldPosition.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

export const earthFragmentShader = /* glsl */ `
  uniform sampler2D uDayMap;
  uniform sampler2D uNightMap;
  uniform sampler2D uWaterMap;
  uniform sampler2D uHeightMap;
  uniform sampler2D uCloudMap;
  uniform vec3 uSunDirection;
  // Zasuk oblakov kot delez obsega (0..1), da sence oblakov sledijo oblakom nad Zemljo.
  uniform float uCloudOffset;
  // Velikost enega teksla visinske karte v UV enotah (1 / sirina, 1 / visina).
  uniform vec2 uHeightTexel;
  uniform float uBumpStrength;

  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vPositionWorld;

  void main() {
    vec3 normal = normalize(vNormalWorld);
    vec3 viewDirection = normalize(cameraPosition - vPositionWorld);
    vec3 sun = normalize(uSunDirection);

    // 1) Relief. Na krogli poznamo smer proti vzhodu in severu, zato tangent ne potrebujemo
    //    kot atribut. Vzhod = (y os) x normala; pri polih je ta vektor nic, zato rezervna smer.
    vec3 east = vec3(normal.z, 0.0, -normal.x);
    float eastLength = length(east);
    east = eastLength > 0.0001 ? east / eastLength : vec3(1.0, 0.0, 0.0);
    vec3 north = cross(normal, east);
    // Naklon tal ocenimo iz razlike visin sosednjih tekslov (u narasca proti vzhodu, v proti severu).
    float heightHere = texture2D(uHeightMap, vUv).r;
    float heightEast = texture2D(uHeightMap, vUv + vec2(uHeightTexel.x, 0.0)).r;
    float heightNorth = texture2D(uHeightMap, vUv + vec2(0.0, uHeightTexel.y)).r;
    // Ce tla proti vzhodu rastejo, je pobocje obrnjeno proti zahodu: normalo nagnemo stran od vzhoda.
    vec3 bumpedNormal = normalize(
      normal - uBumpStrength * ((heightEast - heightHere) * east + (heightNorth - heightHere) * north)
    );

    // 2) Meja dan/noc. Za masko uporabimo gladko normalo krogle, ne reliefne, da je meja mehka
    //    in ne nazobcana. Pas smoothstep priblizno ustreza mraku (nekaj stopinj pod obzorjem).
    float sunCos = dot(normal, sun);
    float dayAmount = smoothstep(-0.12, 0.22, sunCos);

    // 3) Dnevna stran: tekstura krat Lambertova osvetlitev z reliefno normalo. Majhen dodatek
    //    (0.05) prepreci, da bi bila tla tik ob meji cisto crna.
    vec3 dayTexture = texture2D(uDayMap, vUv).rgb;
    float diffuse = max(dot(bumpedNormal, sun), 0.0);
    vec3 dayColor = dayTexture * (0.05 + 1.15 * diffuse);

    // 4) Oblaki: delez pokritosti tocke pod oblakom. UV zamaknemo za zasuk oblacne plasti.
    float cloudCover = texture2D(uCloudMap, vec2(vUv.x - uCloudOffset, vUv.y)).a;
    // Senca oblakov rahlo potemni tla, a samo podnevi.
    dayColor *= 1.0 - 0.35 * cloudCover;

    // 5) Nocna stran. Nocna tekstura je modrikasta (temna celina) z oranznimi lucmi mest.
    //    Luci locimo po tem, da imajo vec rdece kot modre barve, in jih okrepimo; preostanek
    //    teksture pustimo temen, da so celine ponoci ravno se prepoznavne.
    vec3 nightTexture = texture2D(uNightMap, vUv).rgb;
    float cityLights = max(nightTexture.r - 0.7 * nightTexture.b, 0.0);
    vec3 nightColor = nightTexture * 0.55 + vec3(1.0, 0.72, 0.4) * cityLights * 3.5;
    // Oblaki zakrijejo del luci.
    nightColor *= 1.0 - 0.6 * cloudCover;

    vec3 color = mix(nightColor, dayColor, dayAmount);

    // 6) Odsev Sonca na vodi (Blinn-Phong). Maska vode je bela nad morjem, zato kopno ne blesti.
    //    Dva dela: ostra, majhna blescica (visok eksponent) in sirok, sibak sijaj morske gladine.
    //    En sam srednji eksponent je dal velik, moten bel madez.
    float water = texture2D(uWaterMap, vUv).r;
    vec3 halfway = normalize(sun + viewDirection);
    float halfwayCos = max(dot(normal, halfway), 0.0);
    float specular = pow(halfwayCos, 260.0) * 0.3 + pow(halfwayCos, 24.0) * 0.025;
    color += vec3(1.0, 0.92, 0.78) * specular * water * dayAmount * (1.0 - cloudCover);

    // 7) Toplejsi odtenek v pasu mraka; pas je ozek (exp), da ne pobarva cele poloble.
    float twilight = exp(-pow(sunCos * 7.0, 2.0));
    color += vec3(0.55, 0.22, 0.06) * twilight * 0.05;

    // 8) Modri sij ob robu diska (Fresnel): zrak je ob robu najdebelejsi v smeri pogleda.
    //    Na nocni strani je sij sibkejsi, ker zraka ne osvetljuje Sonce.
    float fresnel = pow(1.0 - max(dot(normal, viewDirection), 0.0), 3.0);
    float rimLight = 0.06 + 0.6 * smoothstep(-0.25, 0.5, sunCos);
    color += vec3(0.22, 0.5, 1.0) * fresnel * rimLight;

    gl_FragColor = vec4(color, 1.0);
    // Linearna barva -> izhodni barvni prostor (sRGB). Brez teh vrstic bi bila slika pretemna.
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export const cloudsFragmentShader = /* glsl */ `
  uniform sampler2D uCloudMap;
  uniform vec3 uSunDirection;

  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vPositionWorld;

  void main() {
    vec3 normal = normalize(vNormalWorld);
    // Tekstura je bela s prosojnostjo, zato je pokritost v kanalu alfa.
    float cover = texture2D(uCloudMap, vUv).a;
    // Oblake osvetli isto Sonce kot Zemljo; sicer bi ponoci svetili belo.
    float light = smoothstep(-0.15, 0.35, dot(normal, normalize(uSunDirection)));
    vec3 color = mix(vec3(0.03, 0.04, 0.07), vec3(1.0), light);
    // Ponoci so oblaki skoraj prozorni, da ne zakrijejo luci mest.
    float alpha = cover * mix(0.15, 0.9, light);
    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export const atmosphereVertexShader = /* glsl */ `
  varying vec3 vNormalWorld;
  varying vec3 vPositionWorld;

  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vPositionWorld = worldPosition.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

/*
 * Atmosfera je nekoliko vecja krogla, izrisana z notranje strani (BackSide). Vidimo jo le kot
 * kolobar okoli Zemlje, ker sredino zakrije Zemlja sama.
 */
export const atmosphereFragmentShader = /* glsl */ `
  uniform vec3 uSunDirection;
  uniform vec3 uColor;
  // Kosinus kota med normalo in smerjo pogleda na robu Zemlje (odvisen od polmera lupine).
  uniform float uLimbCos;

  varying vec3 vNormalWorld;
  varying vec3 vPositionWorld;

  void main() {
    vec3 normal = normalize(vNormalWorld);
    vec3 toCamera = normalize(cameraPosition - vPositionWorld);
    // Na zadnji strani lupine normala kaze stran od kamere, zato je skalarni produkt negativen:
    // 0 na zunanjem robu lupine, -uLimbCos tik ob robu Zemlje.
    float facing = -dot(normal, toCamera);
    // Sij je najmocnejsi tik ob Zemlji in navzven pojema; potenca doloca, kako hitro.
    float glow = pow(clamp(facing / uLimbCos, 0.0, 1.0), 2.5);
    // Na nocni strani zraka ne osvetljuje Sonce, zato je kolobar tam temnejsi.
    float lit = mix(0.12, 1.0, smoothstep(-0.35, 0.4, dot(normal, normalize(uSunDirection))));
    gl_FragColor = vec4(uColor * glow * lit, glow * lit);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/*
 * Okrasni sateliti so tocke (gl.POINTS). Velikost je v pikslih, zato jo sami delimo z
 * oddaljenostjo, da so blizji sateliti vecji, kot bi bili v perspektivi.
 */
export const satellitePointsVertexShader = /* glsl */ `
  attribute vec3 color;
  uniform float uSize;
  uniform float uPixelRatio;
  varying vec3 vColor;

  void main() {
    vColor = color;
    vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
    // 3.0 je obicajna razdalja kamere: tam je tocka velika uSize pikslov (CSS).
    gl_PointSize = clamp(uSize * uPixelRatio * (3.0 / -viewPosition.z), 2.0, 12.0 * uPixelRatio);
    gl_Position = projectionMatrix * viewPosition;
  }
`;

export const satellitePointsFragmentShader = /* glsl */ `
  varying vec3 vColor;

  void main() {
    // gl_PointCoord je polozaj znotraj kvadratka tocke (0..1). Iz njega naredimo okroglo,
    // mehko piko: svetlo jedro in hitro pojemajoc sij.
    float distanceFromCenter = length(gl_PointCoord - vec2(0.5)) * 2.0;
    if (distanceFromCenter > 1.0) {
      discard;
    }
    float core = 1.0 - smoothstep(0.0, 0.45, distanceFromCenter);
    float halo = (1.0 - distanceFromCenter) * 0.35;
    float intensity = core + halo;
    gl_FragColor = vec4(vColor * intensity, intensity);
    #include <colorspace_fragment>
  }
`;
