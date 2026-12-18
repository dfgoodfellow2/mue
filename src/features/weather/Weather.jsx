import variables from 'config/variables';
import { memo, useState, useEffect, useCallback } from 'react';
import { formatNumber } from 'utils/formatNumber';

import WeatherIcon from './components/WeatherIcon';
import Expanded from './components/Expanded';
import WeatherSkeleton from './components/WeatherSkeleton';

import EventBus from 'utils/eventbus';

import { getWeather } from './api/getWeather.js';
import { formatLocationDisplay } from './api/location';

import './weather.scss';

const WeatherWidget = memo(() => {
  const storedLocation = localStorage.getItem('location');
  const [location, setLocation] = useState(
    !storedLocation || storedLocation === variables.getMessage('modals.main.loading')
      ? 'London'
      : storedLocation,
  );
  const [done, setDone] = useState(false);
  const [weatherData, setWeatherData] = useState({});

  const updateWeather = useCallback(async () => {
    const data = await getWeather(location);
    console.log('Weather data received:', data);
    if (data) {
      setWeatherData(data);
      setDone(data.done);
    } else {
      // Fallback if data is undefined
      setWeatherData({ done: true });
      setDone(true);
    }

    const zoomWeather = `${Number((localStorage.getItem('zoomWeather') || 100) / 100)}em`;
    const weatherElement = document.querySelector('.weather');
    if (weatherElement) {
      weatherElement.style.fontSize = zoomWeather;
    }
  }, [location]);

  useEffect(() => {
    const handleRefresh = async (data) => {
      if (data === 'weather') {
        await updateWeather();
      }
    };

    EventBus.on('refresh', handleRefresh);
    updateWeather();

    return () => {
      EventBus.off('refresh', handleRefresh);
    };
  }, [updateWeather]);

  const weatherType = localStorage.getItem('weatherType') || 1;

  if (done === false) {
    return <WeatherSkeleton weatherType={weatherType} />;
  }

  if (!weatherData.weather) {
    return (
      <div className="weather">
        <span className="loc">{formatLocationDisplay(location)}</span>
      </div>
    );
  }

  return (
    <div className="weather">
      <div className="weatherCore">
        <div className="iconAndTemps">
          <div className="weathericon">
            <WeatherIcon name={weatherData.icon} />
            <span>{`${formatNumber(weatherData.weather.temp)}${weatherData.temp_text}`}</span>
          </div>
          {weatherType >= 2 && (
            <span className="minmax">
              <span className="subtitle">
                {`${variables.getMessage('widgets.weather.high')} ${formatNumber(weatherData.weather.temp_max)}${weatherData.temp_text}`}
              </span>
              <span className="subtitle">
                {`${variables.getMessage('widgets.weather.low')} ${formatNumber(weatherData.weather.temp_min)}${weatherData.temp_text}`}
              </span>
            </span>
          )}
        </div>
        {weatherType >= 2 && (
          <div className="extra-info">
            <span>
              {variables.getMessage('widgets.weather.feels_like', {
                amount: `${formatNumber(weatherData.weather.feels_like)}${weatherData.temp_text}`,
              })}
            </span>
            <span className="loc">{formatLocationDisplay(location)}</span>
          </div>
        )}
      </div>
      {weatherType >= 3 && (
        <Expanded weatherType={weatherType} state={weatherData} variables={variables} />
      )}
    </div>
  );
});

WeatherWidget.displayName = 'WeatherWidget';

export { WeatherWidget as default, WeatherWidget };
