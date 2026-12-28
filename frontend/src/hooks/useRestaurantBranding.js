import { useEffect, useState } from 'react';
import { api } from '../services/api/client.js';

export function useRestaurantBranding() {
  const [restaurantName, setRestaurantName] = useState(
    () => localStorage.getItem('restaurant-name') || 'Your Restaurant'
  );

  useEffect(() => {
    let active = true;
    api('/restaurant/branding')
      .then(data => {
        const name = String(data?.restaurantName || '').trim();
        if (!active || !name) return;
        localStorage.setItem('restaurant-name', name);
        setRestaurantName(name);
        document.title = name;
      })
      .catch(() => {
        if (active) document.title = restaurantName;
      });
    return () => { active = false; };
  }, []);

  return restaurantName;
}
