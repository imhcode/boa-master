import { Controller, Get, Param, Query } from '@nestjs/common';
import { PersonaService } from './persona.service';

@Controller('personas')
export class PersonaController {
  constructor(private readonly personaService: PersonaService) {}

  /**
   * List all available personas.
   * Optional query param: ?difficulty=easy|medium|hard|extreme
   * GET /personas
   */
  @Get()
  getAll(@Query('difficulty') difficulty?: string) {
    return this.personaService.getAll(difficulty);
  }

  /**
   * Get a specific persona by key or name.
   * GET /personas/:id
   */
  @Get(':id')
  getById(@Param('id') id: string) {
    return this.personaService.getById(id);
  }
}
