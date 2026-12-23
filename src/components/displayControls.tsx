import { BookOpen, ChevronDown, Sun } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/**
 * The E-ink display menu and the light/dark button. Neither changes the
 * display yet.
 *
 * @returns The two display buttons.
 */
export function DisplayControls() {
  return (
    <div className="flex gap-2">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline">
            <BookOpen aria-hidden="true" />
            E-ink
            <ChevronDown aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel>E-ink display</DropdownMenuLabel>
          <DropdownMenuItem>Black + white</DropdownMenuItem>
          <DropdownMenuItem>Colour</DropdownMenuItem>
          <DropdownMenuItem>
            Off
            <span className="text-primary ml-auto">Current</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Button variant="outline">
        <Sun aria-hidden="true" />
        Light
      </Button>
    </div>
  );
}
