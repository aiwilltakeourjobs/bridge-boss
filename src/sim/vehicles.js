// Vehicle types. A vehicle is four particles: two wheel centres and two roof corners,
// tied together by stiff links (a braced box), with soft links from roof to wheels as
// suspension. Only the wheels touch the road. Units: metres, kg, m/s.
export const VEHICLES = {
  car: {
    key: 'car', name: 'Car', mass: 900, wheelbase: 2.0, wheel: 0.36, roof: 0.95, speed: 4.4, accel: 6.5,
    color: 0xe8524a, gap: 3.2,
  },
  van: {
    key: 'van', name: 'Van', mass: 1500, wheelbase: 2.4, wheel: 0.4, roof: 1.3, speed: 4.0, accel: 6,
    color: 0x3f8fe0, gap: 3.4,
  },
  bus: {
    key: 'bus', name: 'Bus', mass: 2600, wheelbase: 3.4, wheel: 0.45, roof: 1.6, speed: 3.6, accel: 5.5,
    color: 0xf2b632, gap: 3.6,
  },
  truck: {
    key: 'truck', name: 'Truck', mass: 4200, wheelbase: 3.2, wheel: 0.5, roof: 1.55, speed: 3.3, accel: 5.5,
    color: 0x58b368, gap: 3.8,
  },
};

/** Length of the vehicle body (for spacing and drawing). */
export const bodyLength = (v) => v.wheelbase + v.wheel * 2 + 0.5;
