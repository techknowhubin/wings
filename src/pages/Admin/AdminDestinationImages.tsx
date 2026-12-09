import { Image as ImageIcon } from "lucide-react";
import DestinationImagesManager from "@/components/admin/DestinationImagesManager";

export default function AdminDestinationImages() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black tracking-tight flex items-center gap-2">
          <ImageIcon className="h-6 w-6 text-[#005445]" />
          Destination Images Studio
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Centralized image manager for all destinations across the Destinations page, Outstation Cab Fare cards, MegaMenu, and Explore India sections.
        </p>
      </div>

      <DestinationImagesManager />
    </div>
  );
}
