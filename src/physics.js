// Core vehicle physics (Ackermann car + articulated tractor-trailer),
// 2D OBB/SAT collision, and parking bay evaluation for ParkIt Time Trials.

export const CAR_SPEC = {
  width: 1.92,
  length: 4.24,
  wheelbase: 2.62,
  maxSteer: 0.47,         // ~26.9 degrees (realistic ~5.2m turning radius)
  steerSpeed: 2.6,        // rad/s when pressing steer key
  steerReturn: 4.2,       // rad/s return speed when centering
  maxForwardSpeed: 10.5,  // m/s
  maxReverseSpeed: 6.2,   // m/s
  accelForward: 11.5,     // m/s^2
  accelReverse: 8.5,      // m/s^2
  brakeDecel: 20.0,       // m/s^2
  handbrakeDecel: 26.0,   // m/s^2
  coastDecel: 4.8,        // m/s^2
};

export const TRUCK_SPEC = {
  width: 2.34,
  length: 5.8,
  wheelbase: 3.75,
  hitchOffset: -2.15,        // fifth-wheel kingpin on extended tractor tail (zero cab clipping!)
  trailerWidth: 2.40,
  trailerLength: 8.4,
  kingpinFromCenter: 3.75,   // 0.45m front overhang ahead of kingpin -> clears cab even at max jackknife
  kingpinToAxle: 6.5,        // effective trailer wheelbase (kingpin to tandem axle)
  maxJackknife: 1.32,        // ~75.6 deg max cab-to-trailer articulation angle
  maxSteer: 0.50,            // ~28.6 deg semi-truck front axle lock
  steerSpeed: 2.2,
  steerReturn: 3.8,
  maxForwardSpeed: 6.4,      // m/s (~23 km/h — heavier, slower semi-rig pace vs car)
  maxReverseSpeed: 3.6,      // m/s (~13 km/h — controlled trailer backing)
  accelForward: 4.2,         // m/s^2 — deliberate heavy diesel acceleration
  accelReverse: 3.4,         // m/s^2
  brakeDecel: 13.5,          // m/s^2
  handbrakeDecel: 20.0,      // m/s^2
  coastDecel: 3.2,           // m/s^2
};

export function getVehicleSpec(isTruck) {
  return isTruck ? TRUCK_SPEC : CAR_SPEC;
}

export function wrapAngle(a) {
  let r = (a + Math.PI) % (Math.PI * 2);
  if (r < 0) r += Math.PI * 2;
  return r - Math.PI;
}

/**
 * Sync trailer world center (trailerX, trailerZ) from tractor pose + trailerHeading
 * so the fifth-wheel hitch constraint is ALWAYS exact.
 */
export function syncTrailerPose(veh) {
  if (!veh.isTruck) return;
  const spec = TRUCK_SPEC;
  const hitchX = veh.x + Math.sin(veh.heading) * spec.hitchOffset;
  const hitchZ = veh.z + Math.cos(veh.heading) * spec.hitchOffset;
  veh.hitchX = hitchX;
  veh.hitchZ = hitchZ;
  veh.trailerX = hitchX - Math.sin(veh.trailerHeading) * spec.kingpinFromCenter;
  veh.trailerZ = hitchZ - Math.cos(veh.trailerHeading) * spec.kingpinFromCenter;
}

/**
 * 2D Oriented Bounding Box helper (XZ plane).
 * heading = 0 points along +Z (forward = [sin(h), cos(h)], right = [cos(h), -sin(h)]).
 */
export function getOBBCorners(x, z, heading, width, length) {
  const hw = width * 0.5;
  const hl = length * 0.5;
  const sinH = Math.sin(heading);
  const cosH = Math.cos(heading);
  const fx = sinH * hl;
  const fz = cosH * hl;
  const rx = cosH * hw;
  const rz = -sinH * hw;

  return [
    { x: x + fx + rx, z: z + fz + rz },
    { x: x + fx - rx, z: z + fz - rz },
    { x: x - fx - rx, z: z - fz - rz },
    { x: x - fx + rx, z: z - fz + rz },
  ];
}

function getAxes(corners) {
  const e0x = corners[1].x - corners[0].x;
  const e0z = corners[1].z - corners[0].z;
  const l0 = Math.hypot(e0x, e0z) || 1;

  const e1x = corners[2].x - corners[1].x;
  const e1z = corners[2].z - corners[1].z;
  const l1 = Math.hypot(e1x, e1z) || 1;

  return [
    { x: -e0z / l0, z: e0x / l0 },
    { x: -e1z / l1, z: e1x / l1 },
  ];
}

function projectCorners(corners, axis) {
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < corners.length; i++) {
    const p = corners[i].x * axis.x + corners[i].z * axis.z;
    if (p < min) min = p;
    if (p > max) max = p;
  }
  return { min, max };
}

/**
 * SAT test between two OBBs. Returns null if separated, or { nx, nz, depth } pushing A out of B.
 */
export function testOBBCollision(cornersA, centerA, cornersB, centerB) {
  const axes = [...getAxes(cornersA), ...getAxes(cornersB)];
  let minOverlap = Infinity;
  let bestAxis = null;

  for (let i = 0; i < axes.length; i++) {
    const axis = axes[i];
    const pA = projectCorners(cornersA, axis);
    const pB = projectCorners(cornersB, axis);
    const overlap = Math.min(pA.max, pB.max) - Math.max(pA.min, pB.min);
    if (overlap <= 0) return null;
    if (overlap < minOverlap) {
      minOverlap = overlap;
      bestAxis = axis;
    }
  }

  const dx = centerA.x - centerB.x;
  const dz = centerA.z - centerB.z;
  let nx = bestAxis.x;
  let nz = bestAxis.z;
  if (dx * nx + dz * nz < 0) {
    nx = -nx;
    nz = -nz;
  }

  return { nx, nz, depth: minOverlap };
}

function evalCornersInBay(corners, target) {
  const sinT = Math.sin(target.rot);
  const cosT = Math.cos(target.rot);
  const halfW = target.width * 0.5;
  const halfL = target.length * 0.5;

  let insideCount = 0;
  let maxExcess = 0;

  for (let i = 0; i < corners.length; i++) {
    const dx = corners[i].x - target.x;
    const dz = corners[i].z - target.z;
    const localForward = dx * sinT + dz * cosT;
    const localRight = dx * cosT - dz * sinT;

    const exW = Math.max(0, Math.abs(localRight) - halfW);
    const exL = Math.max(0, Math.abs(localForward) - halfL);
    const ex = Math.hypot(exW, exL);
    if (ex <= 0.03) {
      insideCount++;
    } else if (ex > maxExcess) {
      maxExcess = ex;
    }
  }

  return { insideCount, maxExcess };
}

/**
 * Evaluate how well the car OR truck+trailer rig is parked inside the target bay.
 * - Parallel bays accept either direction (0° or 180°).
 * - Standard (garage / loading dock) bays require backing in (front facing OUT along target.rot).
 */
export function evaluateParking(veh, target) {
  const spec = getVehicleSpec(veh.isTruck);
  const cabCorners = getOBBCorners(veh.x, veh.z, veh.heading, spec.width * 0.94, spec.length * 0.96);

  let corners = cabCorners;
  let totalCorners = 4;
  let evalCenterX = veh.x;
  let evalCenterZ = veh.z;

  if (veh.isTruck) {
    syncTrailerPose(veh);
    const trCorners = getOBBCorners(
      veh.trailerX,
      veh.trailerZ,
      veh.trailerHeading,
      TRUCK_SPEC.trailerWidth * 0.94,
      TRUCK_SPEC.trailerLength * 0.96
    );
    corners = [...cabCorners, ...trCorners];
    totalCorners = 8;
    evalCenterX = (veh.x + veh.trailerX) * 0.5;
    evalCenterZ = (veh.z + veh.trailerZ) * 0.5;
  }

  const { insideCount, maxExcess } = evalCornersInBay(corners, target);

  const allowBothDirs = Boolean(target.parallel || target.anyDirection);
  const cabDiff = Math.abs(wrapAngle(veh.heading - target.rot));
  const cabAngleErr = allowBothDirs ? Math.min(cabDiff, Math.abs(Math.PI - cabDiff)) : cabDiff;

  let angleErr = cabAngleErr;
  let trailerCrooked = false;
  let wrongDirection = !allowBothDirs && cabDiff > Math.PI * 0.62;

  if (veh.isTruck) {
    const trDiff = Math.abs(wrapAngle(veh.trailerHeading - target.rot));
    const trAngleErr = allowBothDirs ? Math.min(trDiff, Math.abs(Math.PI - trDiff)) : trDiff;
    const kinkErr = Math.abs(wrapAngle(veh.heading - veh.trailerHeading));
    angleErr = Math.max(cabAngleErr, trAngleErr);
    if (!allowBothDirs && trDiff > Math.PI * 0.62) {
      wrongDirection = true;
    }
    trailerCrooked = !wrongDirection && kinkErr > 0.24;
  }

  const maxAngleErr = veh.isTruck ? 0.22 : 0.24;
  const centerDist = Math.hypot(evalCenterX - target.x, evalCenterZ - target.z);
  const nearBay = centerDist < Math.max(target.width, target.length) * 1.15;

  const allInside = insideCount === totalCorners;
  const angleOk = angleErr <= maxAngleErr && !trailerCrooked;
  const stopped = Math.abs(veh.speed) < 0.18;

  const cornerScore = insideCount / totalCorners;
  const angleScore = wrongDirection ? 0 : Math.max(0, 1 - angleErr / (maxAngleErr * 2.2));
  const distScore = Math.max(0, 1 - maxExcess / (veh.isTruck ? 2.6 : 1.8));
  const score = nearBay ? Math.min(1, cornerScore * 0.45 + distScore * 0.35 + angleScore * 0.2) : 0;

  // Precision Alignment Grade (0..100%) when parked cleanly inside bay
  const sinT = Math.sin(target.rot);
  const cosT = Math.cos(target.rot);
  const cdx = evalCenterX - target.x;
  const cdz = evalCenterZ - target.z;
  const latOff = Math.abs(cdx * cosT - cdz * sinT);
  const lonOff = Math.abs(cdx * sinT + cdz * cosT);
  const maxLat = Math.max(0.45, (target.width - spec.width) * 0.55);
  const maxLon = Math.max(0.8, veh.isTruck ? 2.2 : 1.0);
  const centerPrecision = Math.max(0, 1 - (latOff / maxLat) * 0.65 - (lonOff / maxLon) * 0.35);
  const anglePrecision = wrongDirection ? 0 : Math.max(0, 1 - angleErr / maxAngleErr);
  const alignPct = allInside && angleOk
    ? Math.max(60, Math.min(100, Math.round((centerPrecision * 0.6 + anglePrecision * 0.4) * 100)))
    : Math.round(score * 75);

  return {
    nearBay,
    insideCount,
    totalCorners,
    allInside,
    angleOk,
    wrongDirection,
    trailerCrooked,
    angleErrDeg: (angleErr * 180) / Math.PI,
    alignPct,
    stopped,
    readyToPark: allInside && angleOk && stopped,
    alignedMoving: allInside && angleOk && !stopped,
    score,
  };
}

/**
 * Sample an interpolated pose from recorded ghost keyframes:
 * Each frame is [t, x, z, heading] or [t, x, z, heading, trailerHeading].
 */
export function sampleGhostPose(frames, elapsed) {
  if (!frames || frames.length < 2) return null;
  if (elapsed <= frames[0][0]) {
    const f = frames[0];
    return { x: f[1], z: f[2], heading: f[3], trailerHeading: f[4] ?? f[3], finished: false };
  }
  const last = frames[frames.length - 1];
  if (elapsed >= last[0]) {
    return { x: last[1], z: last[2], heading: last[3], trailerHeading: last[4] ?? last[3], finished: true };
  }
  // Binary search for surrounding frames
  let lo = 0;
  let hi = frames.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (frames[mid][0] <= elapsed) lo = mid;
    else hi = mid;
  }
  const a = frames[lo];
  const b = frames[hi];
  const span = Math.max(0.0001, b[0] - a[0]);
  const u = (elapsed - a[0]) / span;
  const lerpAngle = (angA, angB) => angA + wrapAngle(angB - angA) * u;

  return {
    x: a[1] + (b[1] - a[1]) * u,
    z: a[2] + (b[2] - a[2]) * u,
    heading: lerpAngle(a[3], b[3]),
    trailerHeading: lerpAngle(a[4] ?? a[3], b[4] ?? b[3]),
    finished: false,
  };
}

function checkPointInVehicle(px, pz, vx, vz, heading, width, length, pad = 0.25) {
  const dx = px - vx;
  const dz = pz - vz;
  if (dx * dx + dz * dz > (length * 0.6 + 1.5) ** 2) return false;
  const sinH = Math.sin(heading);
  const cosH = Math.cos(heading);
  const lf = dx * sinH + dz * cosH;
  const lr = dx * cosH - dz * sinH;
  return Math.abs(lf) < length * 0.5 + pad && Math.abs(lr) < width * 0.5 + pad;
}

/**
 * Step car or articulated truck+trailer physics, resolve collisions against static OBBs,
 * lot perimeter walls, and knockable cones.
 */
export function stepVehiclePhysics(veh, input, dt, colliders, lotBounds, cones) {
  if (!Number.isFinite(dt) || dt <= 0) {
    return { distMoved: 0, deltaYaw: 0, bumped: false, bumpKind: null, bumpIntensity: 0, hitPoint: null, jackknifed: false };
  }

  const spec = getVehicleSpec(veh.isTruck);
  const { throttle, brake, steerInput, handbrake, centeringSteer, autoCenter } = input;

  // 1. Steering angle:
  //    - Sticky ON: holds its angle until adjusted or explicitly centered (Center / X)
  //    - Sticky OFF (Auto): real-life caster self-centering — only corrects while moving,
  //      scaling smoothly with rolling speed!
  if (steerInput !== 0) {
    veh.steerAngle = Math.max(
      -spec.maxSteer,
      Math.min(spec.maxSteer, veh.steerAngle + steerInput * (spec.steerSpeed * 0.72) * dt)
    );
  } else if (centeringSteer) {
    const maxDelta = spec.steerReturn * 1.45 * dt;
    if (Math.abs(veh.steerAngle) <= maxDelta) {
      veh.steerAngle = 0;
    } else {
      veh.steerAngle -= Math.sign(veh.steerAngle) * maxDelta;
    }
  } else if (autoCenter) {
    const absSpeed = Math.abs(veh.speed);
    if (absSpeed > 0.08) {
      const speedFactor = Math.min(1.35, absSpeed / 5.5);
      const dirFactor = veh.speed < 0 ? 0.65 : 1.0;
      const maxDelta = spec.steerReturn * speedFactor * dirFactor * dt;
      if (Math.abs(veh.steerAngle) <= maxDelta) {
        veh.steerAngle = 0;
      } else {
        veh.steerAngle -= Math.sign(veh.steerAngle) * maxDelta;
      }
    }
  }

  // 2. Longitudinal acceleration / braking / reverse
  veh.isBraking = false;
  veh.isReversing = false;

  if (handbrake) {
    veh.isBraking = true;
    const dec = spec.handbrakeDecel * dt;
    if (Math.abs(veh.speed) <= dec) veh.speed = 0;
    else veh.speed -= Math.sign(veh.speed) * dec;
  } else if (throttle > 0) {
    if (veh.speed < -0.25) {
      veh.isBraking = true;
      veh.speed = Math.min(0, veh.speed + spec.brakeDecel * dt);
    } else {
      veh.speed = Math.min(spec.maxForwardSpeed, veh.speed + spec.accelForward * throttle * dt);
    }
  } else if (brake > 0) {
    if (veh.speed > 0.25) {
      veh.isBraking = true;
      veh.speed = Math.max(0, veh.speed - spec.brakeDecel * dt);
    } else {
      veh.isReversing = true;
      veh.speed = Math.max(-spec.maxReverseSpeed, veh.speed - spec.accelReverse * brake * dt);
    }
  } else {
    const dec = spec.coastDecel * dt;
    if (Math.abs(veh.speed) <= dec) veh.speed = 0;
    else veh.speed -= Math.sign(veh.speed) * dec;
  }

  if (veh.speed < -0.05) {
    veh.isReversing = true;
  }

  // 3. Ackermann bicycle kinematics (+ articulated fifth-wheel trailer kinematics!)
  const prevX = veh.x;
  const prevZ = veh.z;
  const prevHeading = veh.heading;
  let deltaYaw = 0;
  let jackknifed = false;

  if (Math.abs(veh.speed) > 0.001) {
    const angularVel = (veh.speed / spec.wheelbase) * Math.tan(veh.steerAngle);
    deltaYaw = angularVel * dt;
    const midHeading = veh.heading + deltaYaw * 0.5;

    veh.x += Math.sin(midHeading) * veh.speed * dt;
    veh.z += Math.cos(midHeading) * veh.speed * dt;
    veh.heading += deltaYaw;

    if (veh.isTruck) {
      // Exact articulated tractor-trailer hitch angle equation:
      // d(theta_t)/dt = (v * sin(theta_c - theta_t) - d_hitch * omega_c * cos(theta_c - theta_t)) / L_t
      // Note: hitchOffset is negative (-1.45), so +hitchOffset * angularVel * cos(...) has the exact sign.
      const relAngle = wrapAngle(midHeading - veh.trailerHeading);
      const trailerOmega =
        (veh.speed * Math.sin(relAngle) + spec.hitchOffset * angularVel * Math.cos(relAngle)) /
        spec.kingpinToAxle;
      veh.trailerHeading += trailerOmega * dt;

      // Enforce physical jackknife stop so trailer cannot clip through cab
      const newRel = wrapAngle(veh.heading - veh.trailerHeading);
      if (Math.abs(newRel) > spec.maxJackknife) {
        jackknifed = true;
        const clampedRel = Math.sign(newRel) * spec.maxJackknife;
        veh.trailerHeading = veh.heading - clampedRel;
        // If reversing into the jackknife stop, gently damp reverse speed
        if (veh.speed < 0) {
          veh.speed *= 0.65;
        }
      }
      syncTrailerPose(veh);
    }
  } else if (veh.isTruck) {
    syncTrailerPose(veh);
  }

  const wheelRadius = veh.isTruck ? 0.46 : 0.34;
  veh.wheelSpin += (veh.speed * dt) / wheelRadius;

  // 4. Collision resolution (multi-pass for tractor AND trailer!)
  let bumped = false;
  let bumpKind = null;
  let bumpIntensity = 0;
  let hitPoint = null;

  const hw = lotBounds.width * 0.5 - 0.55;
  const hl = lotBounds.height * 0.5 - 0.55;

  const resolveBodyWalls = (corners, bodyCenter, isTrailerBody) => {
    let pushX = 0;
    let pushZ = 0;
    for (let i = 0; i < corners.length; i++) {
      const c = corners[i];
      if (c.x < -hw) pushX = Math.max(pushX, -hw - c.x);
      if (c.x > hw) pushX = Math.min(pushX, hw - c.x);
      if (c.z < -hl) pushZ = Math.max(pushZ, -hl - c.z);
      if (c.z > hl) pushZ = Math.min(pushZ, hl - c.z);
    }
    if (pushX === 0 && pushZ === 0) return false;

    veh.x += pushX;
    veh.z += pushZ;
    if (isTrailerBody) {
      // Gently swing trailer away from wall contact while maintaining hitch
      const nLen = Math.hypot(pushX, pushZ) || 1;
      const nx = pushX / nLen;
      const nz = pushZ / nLen;
      const rX = bodyCenter.x - veh.hitchX;
      const rZ = bodyCenter.z - veh.hitchZ;
      const torque = rZ * nx - rX * nz;
      veh.trailerHeading += Math.max(-0.04, Math.min(0.04, torque * 0.015));
      syncTrailerPose(veh);
    } else if (veh.isTruck) {
      syncTrailerPose(veh);
    }

    const spd = Math.abs(veh.speed);
    if (spd > 0.35) {
      bumped = true;
      bumpKind = 'wall';
      bumpIntensity = Math.max(bumpIntensity, Math.min(1, spd / 5));
      hitPoint = { x: bodyCenter.x - Math.sign(pushX) * 0.9, z: bodyCenter.z - Math.sign(pushZ) * 0.9 };
    }
    const fwdX = Math.sin(veh.heading);
    const fwdZ = Math.cos(veh.heading);
    const nLen = Math.hypot(pushX, pushZ) || 1;
    const dot = (fwdX * (pushX / nLen) + fwdZ * (pushZ / nLen)) * Math.sign(veh.speed || 1);
    if (dot < -0.15) veh.speed *= -0.18;
    else veh.speed *= 0.82;
    return true;
  };

  const resolveBodyObstacles = (corners, bodyCenter, bodyRadius, isTrailerBody) => {
    for (let i = 0; i < colliders.length; i++) {
      const col = colliders[i];
      const dx = bodyCenter.x - col.x;
      const dz = bodyCenter.z - col.z;
      const maxR = col.radius + bodyRadius;
      if (dx * dx + dz * dz > maxR * maxR) continue;

      const res = testOBBCollision(corners, bodyCenter, col.corners, col);
      if (res) {
        veh.x += res.nx * (res.depth + 0.004);
        veh.z += res.nz * (res.depth + 0.004);
        if (isTrailerBody) {
          const rX = bodyCenter.x - veh.hitchX;
          const rZ = bodyCenter.z - veh.hitchZ;
          const torque = rZ * res.nx - rX * res.nz;
          veh.trailerHeading += Math.max(-0.04, Math.min(0.04, torque * 0.014));
          syncTrailerPose(veh);
        } else if (veh.isTruck) {
          syncTrailerPose(veh);
        }

        const spd = Math.abs(veh.speed);
        if (spd > 0.35) {
          bumped = true;
          bumpKind = col.kind || 'car';
          bumpIntensity = Math.max(bumpIntensity, Math.min(1, spd / 4.5));
          hitPoint = {
            x: bodyCenter.x - res.nx * (spec.width * 0.45),
            z: bodyCenter.z - res.nz * (spec.width * 0.45),
          };
        }

        const vx = Math.sin(veh.heading) * veh.speed;
        const vz = Math.cos(veh.heading) * veh.speed;
        const vDotN = vx * res.nx + vz * res.nz;
        if (vDotN < 0) {
          veh.speed *= -0.15;
          if (!isTrailerBody && Math.abs(veh.steerAngle) > 0.05) {
            veh.heading -= deltaYaw * 0.45;
            if (veh.isTruck) syncTrailerPose(veh);
          }
        } else {
          veh.speed *= 0.85;
        }
        return true;
      }
    }
    return false;
  };

  const cabBroadRadius = Math.hypot(spec.width, spec.length) * 0.5 + 0.4;
  const trailerBroadRadius = veh.isTruck
    ? Math.hypot(TRUCK_SPEC.trailerWidth, TRUCK_SPEC.trailerLength) * 0.5 + 0.4
    : 0;

  for (let pass = 0; pass < 3; pass++) {
    // Tractor / Car walls & obstacles
    const cabCorners = getOBBCorners(veh.x, veh.z, veh.heading, spec.width, spec.length);
    resolveBodyWalls(cabCorners, { x: veh.x, z: veh.z }, false);

    const cabCorners2 = getOBBCorners(veh.x, veh.z, veh.heading, spec.width, spec.length);
    resolveBodyObstacles(cabCorners2, { x: veh.x, z: veh.z }, cabBroadRadius, false);

    // Articulated Trailer walls & obstacles
    if (veh.isTruck) {
      syncTrailerPose(veh);
      const trCorners = getOBBCorners(
        veh.trailerX,
        veh.trailerZ,
        veh.trailerHeading,
        TRUCK_SPEC.trailerWidth,
        TRUCK_SPEC.trailerLength
      );
      resolveBodyWalls(trCorners, { x: veh.trailerX, z: veh.trailerZ }, true);

      const trCorners2 = getOBBCorners(
        veh.trailerX,
        veh.trailerZ,
        veh.trailerHeading,
        TRUCK_SPEC.trailerWidth,
        TRUCK_SPEC.trailerLength
      );
      resolveBodyObstacles(trCorners2, { x: veh.trailerX, z: veh.trailerZ }, trailerBroadRadius, true);
    }
  }

  // 5. Knockable traffic cones (checked against both tractor and trailer!)
  if (cones && cones.length > 0) {
    for (let i = 0; i < cones.length; i++) {
      const cone = cones[i];
      if (!cone.knocked) {
        const hitCab = checkPointInVehicle(cone.x, cone.z, veh.x, veh.z, veh.heading, spec.width, spec.length);
        const hitTr =
          veh.isTruck &&
          checkPointInVehicle(
            cone.x,
            cone.z,
            veh.trailerX,
            veh.trailerZ,
            veh.trailerHeading,
            TRUCK_SPEC.trailerWidth,
            TRUCK_SPEC.trailerLength
          );
        if (hitCab || hitTr) {
          cone.knocked = true;
          const refX = hitTr ? veh.trailerX : veh.x;
          const refZ = hitTr ? veh.trailerZ : veh.z;
          const dx = cone.x - refX;
          const dz = cone.z - refZ;
          const len = Math.hypot(dx, dz) || 1;
          const impulse = Math.max(2.2, Math.abs(veh.speed) * 0.85);
          cone.vx = (dx / len) * impulse + Math.sin(veh.heading) * veh.speed * 0.4;
          cone.vz = (dz / len) * impulse + Math.cos(veh.heading) * veh.speed * 0.4;
          cone.tiltAxisX = -dz / len;
          cone.tiltAxisZ = dx / len;
          cone.justKnocked = true;
          bumped = true;
          if (!bumpKind) bumpKind = 'cone';
          bumpIntensity = Math.max(bumpIntensity, 0.35);
          hitPoint = { x: cone.x, z: cone.z };
        }
      } else {
        cone.justKnocked = false;
        cone.x += cone.vx * dt;
        cone.z += cone.vz * dt;
        cone.vx *= Math.pow(0.06, dt);
        cone.vz *= Math.pow(0.06, dt);
        cone.tilt = Math.min(Math.PI * 0.48, cone.tilt + dt * 7.5);
      }
    }
  }

  const distMoved = Math.hypot(veh.x - prevX, veh.z - prevZ);
  const actualDeltaYaw = veh.heading - prevHeading;

  return {
    distMoved,
    deltaYaw: actualDeltaYaw,
    bumped,
    bumpKind,
    bumpIntensity,
    hitPoint,
    jackknifed,
  };
}
