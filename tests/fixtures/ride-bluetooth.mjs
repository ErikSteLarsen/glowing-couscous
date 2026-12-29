export function installRideBluetooth({ cancelTrainerOnce = false, silentFirstConnection = false, ftmsTrainer = false } = {}) {
  function makeDevice(name, serviceId, measurementId, bytes, extraCharacteristics = {}) {
    const characteristic = new EventTarget();
    characteristic.value = new DataView(Uint8Array.from(bytes).buffer);
    if (serviceId === 0x1818) window.setTrainerWatts = (watts) => characteristic.value.setInt16(2, watts, true);
    let notifications;
    let connections = 0;
    characteristic.stopNotifications = async () => clearInterval(notifications);
    characteristic.startNotifications = async () => {
      if (silentFirstConnection && serviceId === cyclingPowerService && connections === 1) return;
      notifications = setInterval(() => {
        if (window.trainerQuiet && serviceId === cyclingPowerService) return;
        characteristic.dispatchEvent(new Event('characteristicvaluechanged'));
      }, 400);
    };
    return Object.assign(new EventTarget(), {
      id: name,
      name,
      gatt: {
        async connect() { connections++; return this; },
        async getPrimaryService(id) {
          if (id !== serviceId) throw new DOMException('Missing service', 'NotFoundError');
          return {
            async getCharacteristic(characteristicId) {
              if (characteristicId === measurementId) return characteristic;
              const extra = extraCharacteristics[characteristicId];
              if (!extra) throw new DOMException('Missing characteristic', 'NotFoundError');
              return extra;
            },
          };
        },
        disconnect() { clearInterval(notifications); },
      },
    });
  }

  function makeFtmsTrainer() {
    const controlPoint = new EventTarget();
    const writes = window.ftmsControlWrites = [];
    let subscribed = false;
    controlPoint.startNotifications = async () => { subscribed = true; };
    controlPoint.stopNotifications = async () => { subscribed = false; };
    controlPoint.writeValueWithResponse = async (buffer) => {
      const bytes = new Uint8Array(buffer);
      writes.push(Array.from(bytes));
      if (subscribed) {
        controlPoint.value = new DataView(Uint8Array.of(0x80, bytes[0], 0x01).buffer);
        controlPoint.dispatchEvent(new Event('characteristicvaluechanged'));
      }
    };
    // Indoor Bike Data with cadence and power, omitting speed. Cadence is in half-rpm units.
    return makeDevice('Tacx Flux', 0x1826, 0x2ad2, [0x45, 0, 75 * 2, 0, 234, 0], { 0x2ad9: controlPoint });
  }

  const cyclingPowerService = 0x1818;
  const heartRateService = 0x180d;
  const cadenceService = 0x1816;
  const trainer = ftmsTrainer ? makeFtmsTrainer() : makeDevice('Tacx Flux', cyclingPowerService, 0x2a63, [0, 0, 210, 0]);
  const heartRate = makeDevice('HRM-Pro', heartRateService, 0x2a37, [0, 142]);
  const cadence = makeDevice('Garmin Cadence', cadenceService, 0x2a5b, [0]);
  window.rideTrainer = trainer;
  Object.defineProperty(navigator, 'bluetooth', {
    configurable: true,
    value: Object.assign(new EventTarget(), {
      async getAvailability() { return true; },
      async requestDevice(options) {
        if (!navigator.userActivation.isActive) throw new Error('Missing user activation');
        if (options.acceptAllDevices && new URLSearchParams(location.search).has('denyBluetooth')) {
          throw new DOMException('Pairing denied', 'NotAllowedError');
        }
        if (options.optionalServices.includes(heartRateService) && !options.optionalServices.includes(cyclingPowerService)) return heartRate;
        if (options.optionalServices.length === 1 && options.optionalServices.includes(cadenceService)) return cadence;
        if (cancelTrainerOnce) {
          cancelTrainerOnce = false;
          throw new DOMException('User cancelled the requestDevice() chooser.', 'NotFoundError');
        }
        return trainer;
      },
    }),
  });
}
