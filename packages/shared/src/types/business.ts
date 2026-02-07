export interface BusinessBase {
  id: string;
  name: string;
  crossBusinessVisibility: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BusinessWithLocations extends BusinessBase {
  locations: Array<{
    id: string;
    name: string;
  }>;
}

export interface CreateBusinessDto {
  name: string;
  crossBusinessVisibility?: boolean;
}

export interface UpdateBusinessDto {
  name?: string;
  crossBusinessVisibility?: boolean;
}
