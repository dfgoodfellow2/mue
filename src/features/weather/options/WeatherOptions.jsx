import { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { MdAutoAwesome, MdInfoOutline } from 'react-icons/md';
import { Header, Row, Content, Action, PreferencesWrapper } from 'components/Layout/Settings';
import { useLocalStorageState } from 'utils/useLocalStorageState';
import { Radio, Dropdown, Checkbox } from 'components/Form/Settings';
import variables from 'config/variables';
import { formatReverseGeocodeEntry } from '../api/location';
import { Tooltip } from 'components/Elements';

const useWeatherSettings = () => {
  const [location, setLocation] = useLocalStorageState('location', '');
  const [windSpeed, setWindSpeed] = useLocalStorageState('windspeed', 'true');
  const [autoLocating, setAutoLocating] = useState(false);

  const showReminder = useCallback(() => {
    document.querySelector('.reminder-info').style.display = 'flex';
    localStorage.setItem('showReminder', true);
  }, []);

  useEffect(() => {
    if (location === variables.getMessage('modals.main.loading')) {
      localStorage.removeItem('currentWeather');
      localStorage.removeItem('weatherCoords');
      setLocation('London');
    }
  }, [location, setLocation]);

  const changeLocation = (e) => {
    localStorage.removeItem('currentWeather');
    localStorage.removeItem('weatherCoords');
    setLocation(e.target.value);
    showReminder();
  };

  const getAutoLocation = useCallback(() => {
    if (!navigator.geolocation) {
      toast.error(variables.getMessage('toasts.error'));
      return;
    }

    setAutoLocating(true);

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const response = await fetch(
            `${variables.constants.API_URL}/gps?latitude=${position.coords.latitude}&longitude=${position.coords.longitude}`,
          );
          if (!response.ok) {
            throw new Error(`GPS lookup failed: ${response.status}`);
          }
          const data = await response.json();
          const entry = Array.isArray(data) ? data[0] : data;
          const name = formatReverseGeocodeEntry(entry) || entry?.name;
          if (!name) {
            throw new Error('No location name returned');
          }
          localStorage.removeItem('currentWeather');
          localStorage.setItem(
            'weatherCoords',
            JSON.stringify({
              lat: position.coords.latitude,
              lon: position.coords.longitude,
            }),
          );
          setLocation(name);
          showReminder();
        } catch (err) {
          console.error('[weather] auto location failed', err);
          toast.error(variables.getMessage('toasts.error'));
        } finally {
          setAutoLocating(false);
        }
      },
      (error) => {
        console.error('[weather] geolocation error', error);
        setAutoLocating(false);
        toast.error(variables.getMessage('toasts.error'));
      },
      {
        enableHighAccuracy: false,
        timeout: 15000,
        maximumAge: 300000,
      },
    );
  }, [setLocation, showReminder]);

  return {
    location,
    windSpeed: windSpeed !== 'true',
    setWindSpeed,
    changeLocation,
    getAutoLocation,
    autoLocating,
  };
};

const WeatherOptions = () => {
  const { location, windSpeed, setWindSpeed, changeLocation, getAutoLocation, autoLocating } =
    useWeatherSettings();
  const weatherType = localStorage.getItem('weatherType');
  const WEATHER_SECTION = 'modals.main.settings.sections.weather';

  const WidgetType = () => (
    <Row>
      <Content title={variables.getMessage(`${WEATHER_SECTION}.widget_type`)} />
      <Action>
        <Dropdown
          label={variables.getMessage('modals.main.settings.sections.time.type')}
          name="weatherType"
          category="weather"
          onChange={() => this.forceUpdate()}
          items={[
            { value: '1', text: variables.getMessage(`${WEATHER_SECTION}.options.basic`) },
            { value: '2', text: variables.getMessage(`${WEATHER_SECTION}.options.standard`) },
            { value: '3', text: variables.getMessage(`${WEATHER_SECTION}.options.expanded`) },
            { value: '4', text: variables.getMessage(`${WEATHER_SECTION}.options.custom`) },
          ]}
        />
      </Action>
    </Row>
  );

  const LocationSetting = () => (
    <Row>
      <Content title={variables.getMessage(`${WEATHER_SECTION}.location`)} />
      <Action>
        <div className="text-field-container">
          <div className="text-field">
            <div className="text-field-header">
              <label
                className="text-field-label"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                {variables.getMessage(`${WEATHER_SECTION}.location`)}
                <Tooltip
                  title={
                    <span
                      style={{
                        display: 'inline-block',
                        maxWidth: '220px',
                        whiteSpace: 'normal',
                        lineHeight: 1.35,
                      }}
                    >
                      {variables.getMessage(`${WEATHER_SECTION}.location_hint`)}
                    </span>
                  }
                >
                  <span
                    className="weather-location-hint"
                    aria-label={variables.getMessage(`${WEATHER_SECTION}.location_hint`)}
                    style={{
                      display: 'inline-flex',
                      cursor: 'help',
                      fontSize: '14px',
                      lineHeight: 1,
                    }}
                  >
                    <MdInfoOutline />
                  </span>
                </Tooltip>
              </label>
              <span className="text-field-reset" onClick={getAutoLocation}>
                <MdAutoAwesome />
                {variables.getMessage(`${WEATHER_SECTION}.auto`)}
              </span>
            </div>
            <input
              type="text"
              className="text-field-input"
              value={autoLocating ? variables.getMessage('modals.main.loading') : location}
              onChange={changeLocation}
              placeholder="London"
            />
          </div>
        </div>
      </Action>
    </Row>
  );

  const TemperatureFormat = () => (
    <Row final={weatherType !== '4'}>
      <Content title={variables.getMessage(`${WEATHER_SECTION}.temp_format.title`)} />
      <Action>
        <Radio
          name="tempformat"
          options={[
            {
              name: `${variables.getMessage(`${WEATHER_SECTION}.temp_format.celsius`)} (°C)`,
              value: 'celsius',
            },
            {
              name: `${variables.getMessage(`${WEATHER_SECTION}.temp_format.fahrenheit`)} (°F)`,
              value: 'fahrenheit',
            },
            {
              name: `${variables.getMessage(`${WEATHER_SECTION}.temp_format.kelvin`)} (K)`,
              value: 'kelvin',
            },
          ]}
          category="weather"
        />
      </Action>
    </Row>
  );

  const CustomOptions = () => {
    const weatherOptions = [
      {
        name: 'weatherdescription',
        textKey: `${WEATHER_SECTION}.extra_info.show_description`,
      },
      {
        name: 'cloudiness',
        textKey: `${WEATHER_SECTION}.extra_info.cloudiness`,
      },
      { name: 'humidity', textKey: `${WEATHER_SECTION}.extra_info.humidity` },
      {
        name: 'visibility',
        textKey: `${WEATHER_SECTION}.extra_info.visibility`,
      },
      {
        name: 'windspeed',
        textKey: `${WEATHER_SECTION}.extra_info.wind_speed`,
        onChange: () => setWindSpeed(localStorage.getItem('windspeed') !== 'true'),
      },
      {
        name: 'windDirection',
        textKey: `${WEATHER_SECTION}.extra_info.wind_direction`,
        disabled: windSpeed,
      },
      {
        name: 'atmosphericpressure',
        textKey: `${WEATHER_SECTION}.extra_info.atmospheric_pressure`,
      },
    ];

    return (
      <Row final={true}>
        <Content title={variables.getMessage(`${WEATHER_SECTION}.custom_settings`)} />
        <Action>
          {weatherOptions.map((item) => (
            <Checkbox
              key={item.name}
              name={item.name}
              text={variables.getMessage(item.textKey)}
              category="weather"
              onChange={item.onChange}
              disabled={item.disabled}
            />
          ))}
        </Action>
      </Row>
    );
  };

  return (
    <>
      <Header
        title={variables.getMessage(`${WEATHER_SECTION}.title`)}
        setting="weatherEnabled"
        category="widgets"
        zoomSetting="zoomWeather"
        zoomCategory="weather"
        visibilityToggle={true}
      />
      <PreferencesWrapper
        setting="weatherEnabled"
        zoomSetting="zoomWeather"
        zoomCategory="weather"
        visibilityToggle={true}
      >
        <WidgetType />
        {/* https://stackoverflow.com/a/65328486 when using inputs it may defocus so we do the {} instead of <> */}
        {LocationSetting()}
        <TemperatureFormat />
        {weatherType === '4' && <CustomOptions />}
      </PreferencesWrapper>
    </>
  );
};

export { WeatherOptions as default, WeatherOptions };
