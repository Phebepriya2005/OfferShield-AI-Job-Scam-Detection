# OfferShield backend image

# 1. Start from a small Linux with Python already installed.
FROM python:3.14-slim

# 2. Settings for the build. TESSERACT_CMD tells the app where Linux keeps Tesseract
#    (on your Windows laptop it was C:\Program Files\Tesseract-OCR\tesseract.exe).
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    TESSERACT_CMD=/usr/bin/tesseract

# 3. Install Tesseract. It is a program, not a Python package, so pip cannot install it.
RUN apt-get update \
    && apt-get install -y --no-install-recommends tesseract-ocr \
    && rm -rf /var/lib/apt/lists/*

# 4. Work inside the folder /app.
WORKDIR /app

# 5. Install the Python packages. Doing this BEFORE copying the code means Docker can
#    reuse this slow step when only your code changes.
COPY requirements.txt .
RUN pip install -r requirements.txt

# 6. Copy the application code.
COPY . .

# 7. Collect the admin site's styling files. The values here are used only for this
#    one command, and never at run time (the real SECRET_KEY comes from Render).
RUN DEBUG=False SECRET_KEY=build-time-only-this-value-is-never-used-at-runtime-0123456789 \
    python manage.py collectstatic --noinput

# 8. Do not run as the all-powerful "root" user.
RUN useradd --create-home appuser && chown -R appuser /app
USER appuser

# 9. Start the app: first bring the database tables up to date, then start Gunicorn.
#    One worker with four threads keeps memory use low on the free plan.
EXPOSE 10000
CMD ["sh", "-c", "python manage.py migrate --noinput && exec gunicorn config.wsgi:application --bind 0.0.0.0:${PORT:-10000} --workers 1 --threads 4 --timeout 90 --worker-tmp-dir /dev/shm --access-logfile -"]