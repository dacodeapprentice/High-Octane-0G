export interface CarSpec {
  id: string;
  name: string;
  team: string;
  number: string;
  bodyColor: string;
  accentColor: string;
  glowColor: string;
  wheelColor: string;
  topSpeedKmh: number;
  accel: number;
  grip: number;
  handling: number;
  description: string;
}

export const CAR_SPECS: CarSpec[] = [
  {
    id: 'valkyrie',
    name: 'Valkyrie',
    team: 'Kurogane Aero',
    number: '07',
    bodyColor: '#1a2333',
    accentColor: '#22d3ee',
    glowColor: '#06b6d4',
    wheelColor: '#94a3b8',
    topSpeedKmh: 430,
    accel: 1.0,
    grip: 1.0,
    handling: 1.0,
    description: 'Balanced twin-prong interceptor',
  },
];
