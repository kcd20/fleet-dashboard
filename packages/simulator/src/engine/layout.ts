import type { Aisle, Edge, Waypoint, WarehouseLayout } from "@fleet/shared";

// The floor plan is generated from a few constants rather than hand-listed,
// so coordinates stay consistent and it's easy to resize later.
//
//   y=4   top corridor   ─L0───L1───L2───L3───L4───L5───L6─
//                         │ ██ │ ██ │ ██ │ ██ │ ██ │ ██ │
//   y=12/19/26 bays       B ██ B ██ B ██ B ██ B ██ B ██ B     (██ = shelving)
//                         │ ██ │ ██ │ ██ │ ██ │ ██ │ ██ │
//   y=34  bottom corridor ─┴──┬─┴──┬─┴──┬─┴──┬─┴──┬─┴──┬─┴─
//   y=38  charging docks      D    D    D    D    D    D

const WIDTH = 60;
const HEIGHT = 40;
const AISLE_COUNT = 6;
const PITCH = 8; // distance between neighbouring lanes
const FIRST_LANE_X = 6;
const RACK_WIDTH = 2;
const RACK_TOP = 8;
const RACK_BOTTOM = 30;
const TOP_Y = 4;
const BOTTOM_Y = 34;
const DOCK_Y = 38;
const BAY_YS = [12, 19, 26];

const laneX = (lane: number) => FIRST_LANE_X + lane * PITCH;

export function createWarehouseLayout(): WarehouseLayout {
  const waypoints: Waypoint[] = [];
  const edges: Edge[] = [];
  const aisles: Aisle[] = [];
  const laneCount = AISLE_COUNT + 1;

  // Shelving sits halfway between two lanes.
  for (let i = 0; i < AISLE_COUNT; i++) {
    const centre = laneX(i) + PITCH / 2;
    aisles.push({
      id: `aisle-${i + 1}`,
      x: centre - RACK_WIDTH / 2,
      y: RACK_TOP,
      width: RACK_WIDTH,
      height: RACK_BOTTOM - RACK_TOP,
    });
  }

  // Lanes: top junction → bays → bottom junction.
  let bayNumber = 1;
  for (let lane = 0; lane < laneCount; lane++) {
    const x = laneX(lane);
    const chain: string[] = [`L${lane}-top`];
    waypoints.push({ id: `L${lane}-top`, kind: "junction", x, y: TOP_Y });
    for (const y of BAY_YS) {
      const id = `bay-${bayNumber}`;
      waypoints.push({ id, kind: "bay", x, y, label: `Bay ${bayNumber}` });
      chain.push(id);
      bayNumber++;
    }
    waypoints.push({ id: `L${lane}-bot`, kind: "junction", x, y: BOTTOM_Y });
    chain.push(`L${lane}-bot`);
    edges.push(...pairs(chain));
  }

  // Docks sit below the shelving, each reached from its own corridor junction.
  const bottomRow: { id: string; x: number }[] = [];
  for (let lane = 0; lane < laneCount; lane++)
    bottomRow.push({ id: `L${lane}-bot`, x: laneX(lane) });
  for (let i = 0; i < AISLE_COUNT; i++) {
    const x = laneX(i) + PITCH / 2;
    const n = i + 1;
    waypoints.push({ id: `D${n}-in`, kind: "junction", x, y: BOTTOM_Y });
    waypoints.push({ id: `dock-${n}`, kind: "dock", x, y: DOCK_Y, label: `Dock ${n}` });
    edges.push([`D${n}-in`, `dock-${n}`]);
    bottomRow.push({ id: `D${n}-in`, x });
  }

  // Corridors join neighbouring junctions left to right.
  const topRow = Array.from({ length: laneCount }, (_, lane) => `L${lane}-top`);
  edges.push(...pairs(topRow));
  edges.push(...pairs(bottomRow.sort((a, b) => a.x - b.x).map((w) => w.id)));

  return { width: WIDTH, height: HEIGHT, aisles, waypoints, edges };
}

function pairs(ids: string[]): Edge[] {
  return ids.slice(1).map((id, i): Edge => [ids[i] as string, id]);
}
