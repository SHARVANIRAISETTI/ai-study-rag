import { BadRequestException, Body, Controller, Delete, Get, Inject, Module, Param, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { DocumentStore, parseDocument } from './documents';
import { ollamaHealth } from './ollama';
import { answerQuestion } from './rag';
import { evaluateRetrieval } from './evaluate';

@Controller('api')
export class StudyController {
  constructor(@Inject(DocumentStore) private readonly store: DocumentStore) {}

  @Get('health')
  async health() { return { api: 'ok', ...await ollamaHealth() }; }

  @Post('collections')
  create() { return this.store.create(); }

  @Get('collections/:id')
  list(@Param('id') id: string) { return this.store.list(id); }

  @Post('collections/:id/documents')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 8 * 1024 * 1024, files: 1, fields: 0 } }))
  async upload(@Param('id') id: string, @UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('Upload a file.');
    this.store.get(id);
    const pages = await parseDocument(file.originalname, file.buffer);
    return this.store.add(id, file.originalname, pages);
  }

  @Post('collections/:id/sample')
  sample(@Param('id') id: string) { return this.store.sample(id); }

  @Delete('collections/:id/documents/:docId')
  remove(@Param('id') id: string, @Param('docId') docId: string) { return this.store.remove(id, docId); }

  @Post('collections/:id/ask')
  async ask(@Param('id') id: string, @Body() body: { question?: unknown } | undefined) {
    if (typeof body?.question !== 'string' || !body.question.trim() || body.question.length > 500) throw new BadRequestException('Enter a question between 1 and 500 characters.');
    const collection = this.store.get(id);
    return answerQuestion(body.question.trim(), collection.chunks);
  }

  @Get('evaluate')
  evaluate() { return evaluateRetrieval(); }
}
@Module({ controllers: [StudyController], providers: [DocumentStore] })
export class AppModule {}
