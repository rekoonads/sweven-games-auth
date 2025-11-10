import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Add a simple health check at the root level as well
  app.getHttpAdapter().get('/', (req, res) => {
    res.status(200).json({ 
      status: 'ok', 
      timestamp: new Date().toISOString(),
      service: 'auth-service'
    });
  });

  const config = new DocumentBuilder()
    .setTitle('Auth Service')
    .setDescription('Authentication service for cloud gaming platform')
    .setVersion('1.0')
    .addTag('auth')
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api', app, document);

  app.enableCors();
  
  // Use the PORT environment variable provided by Railway or default to 3000
  // Parse the PORT as per project specifications
  const port = process.env.PORT ? parseInt(process.env.PORT) : 3000;
  await app.listen(port);
}
bootstrap();