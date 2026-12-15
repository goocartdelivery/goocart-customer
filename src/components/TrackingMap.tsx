import { RideMapPreview } from "@/components/RideMapPreview";

type Props = {
  restaurant: { latitude: number; longitude: number; name: string };
  destination: { latitude: number; longitude: number };
  rider?: { latitude: number; longitude: number; name: string } | null;
  // Optional external height (defaults to 220).
  height?: number;
};

// OSM/Leaflet on web and native. Partner location is supplied only from real
// GPS fixes received from the backend; the map does not simulate movement.
export function TrackingMap({ restaurant, destination, rider, height = 220 }: Props) {
  return <RideMapPreview
    pickup={{ latitude: restaurant.latitude, longitude: restaurant.longitude, address: restaurant.name }}
    drop={{ latitude: destination.latitude, longitude: destination.longitude, address: "Customer" }}
    partner={rider}
    pickupLabel="Restaurant"
    dropLabel="Customer"
    height={height}
    interactive
    followPartner
  />;
}
