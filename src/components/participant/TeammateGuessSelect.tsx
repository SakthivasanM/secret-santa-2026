"use client";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getAvatarUrl, getInitials } from "@/lib/utils";
import type { GuessCandidate } from "@/lib/types/database";

export function TeammateGuessSelect({
  id = "guessSelect",
  name = "guessedSantaId",
  value,
  onValueChange,
  candidates,
  disabled = false,
  placeholder = "Choose a teammate...",
}: {
  id?: string;
  name?: string;
  value: string;
  onValueChange: (val: string) => void;
  candidates: GuessCandidate[];
  disabled?: boolean;
  placeholder?: string;
}) {
  return (
    <>
      <input type="hidden" name={name} value={value} />
      <Select value={value} onValueChange={onValueChange} disabled={disabled}>
        <SelectTrigger id={id} className="h-11">
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {candidates.map((candidate) => (
            <SelectItem
              key={candidate.user_id}
              value={candidate.user_id}
              textValue={candidate.display_name}
            >
              <span className="inline-flex items-center gap-2.5">
                <Avatar className="h-6 w-6 border border-[#D6A84B]/40">
                  <AvatarImage
                    src={getAvatarUrl(
                      candidate.avatar_url,
                      candidate.display_name
                    )}
                    alt={candidate.display_name}
                  />
                  <AvatarFallback className="text-[10px]">
                    {getInitials(candidate.display_name)}
                  </AvatarFallback>
                </Avatar>
                <span className="font-medium text-[#101827]">
                  {candidate.display_name}
                </span>
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </>
  );
}
