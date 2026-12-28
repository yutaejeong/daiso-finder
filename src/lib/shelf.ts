/** 층 표기. 지하는 음수로 온다(-1 → B1). */
export function formatFloor(stairNo: number) {
  return stairNo < 0 ? `B${-stairNo}` : `${stairNo}F`;
}

/** 화면 읽기 프로그램용 진열 위치. */
export function describeShelf(stairNo: number, zoneNo: number) {
  const floor = stairNo < 0 ? `지하${-stairNo}층` : `${stairNo}층`;
  return `진열 위치: ${floor} ${zoneNo}구역`;
}
