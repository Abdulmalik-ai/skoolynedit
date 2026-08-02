import random
import string
import requests
import hashlib
import hmac
import time
import smtplib
from django.core.mail import send_mail  # Make sure this import is at the top
from django.conf import settings
from requests.adapters import HTTPAdapter
from requests.packages.urllib3.util.retry import Retry
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart

def generate_code(length=6):
    return ''.join(random.choices(string.digits, k=length))

def send_email(subject, message, recipient_list, html_message=None):
    """
    Send email with proper SSL handling
    """
    if not settings.EMAIL_HOST or not settings.EMAIL_HOST_USER or not settings.EMAIL_HOST_PASSWORD or not settings.DEFAULT_FROM_EMAIL:
        missing = [key for key, value in {
            'SMTP_HOST': settings.EMAIL_HOST,
            'SMTP_USER': settings.EMAIL_HOST_USER,
            'SMTP_PASS': settings.EMAIL_HOST_PASSWORD,
            'SMTP_FROM': settings.DEFAULT_FROM_EMAIL,
        }.items() if not value]
        print(f"⚠️ Email not configured: missing {', '.join(missing)}")
        print(f"📧 Would have sent: {subject} to {recipient_list}")
        return False
    
    try:
        # Try Django's send_mail
        send_mail(
            subject, 
            message, 
            settings.DEFAULT_FROM_EMAIL, 
            recipient_list, 
            html_message=html_message, 
            fail_silently=False,
        )
        print(f"✅ Email sent successfully: {subject} to {recipient_list}")
        return True
        
    except smtplib.SMTPAuthenticationError as e:
        print(f"❌ Email authentication error: {e}")
        print(f"📧 Would have sent: {subject} to {recipient_list}")
        print("💡 Tip: Check your SMTP_USER and SMTP_PASS in .env")
        return False
        
    except smtplib.SMTPException as e:
        print(f"❌ Email SMTP error: {e}")
        print(f"📧 Would have sent: {subject} to {recipient_list}")
        
        # Fallback: try sending without SSL verification
        try:
            msg = MIMEMultipart()
            msg['Subject'] = subject
            msg['From'] = settings.DEFAULT_FROM_EMAIL
            msg['To'] = ', '.join(recipient_list)
            msg.attach(MIMEText(message, 'plain'))
            
            # Try SSL
            try:
                server = smtplib.SMTP_SSL(settings.EMAIL_HOST, settings.EMAIL_PORT, timeout=30)
                server.login(settings.EMAIL_HOST_USER, settings.EMAIL_HOST_PASSWORD)
                server.send_message(msg)
                server.quit()
                print(f"✅ Email sent via SSL fallback: {subject}")
                return True
            except:
                # Try TLS
                try:
                    server = smtplib.SMTP(settings.EMAIL_HOST, settings.EMAIL_PORT, timeout=30)
                    server.starttls()
                    server.login(settings.EMAIL_HOST_USER, settings.EMAIL_HOST_PASSWORD)
                    server.send_message(msg)
                    server.quit()
                    print(f"✅ Email sent via TLS fallback: {subject}")
                    return True
                except Exception as e3:
                    print(f"❌ All fallback methods failed: {e3}")
                    return False
                    
        except Exception as fallback_error:
            print(f"❌ Fallback email error: {fallback_error}")
            return False
            
    except Exception as e:
        print(f"❌ Email send error: {e}")
        print(f"📧 Would have sent: {subject} to {recipient_list}")
        return False

def get_paystack_secret_key():
    """
    Get Paystack secret key from settings
    """
    from django.conf import settings
    
    paystack_secret = getattr(settings, 'PAYSTACK_SECRET_KEY', None)
    
    if not paystack_secret:
        print("❌ ERROR: No Paystack secret key found in settings")
        return None
    
    return paystack_secret

def get_paystack_session():
    """
    Create a requests session with retry logic for Paystack API calls
    """
    session = requests.Session()
    
    retries = Retry(
        total=3,
        backoff_factor=1,
        status_forcelist=[429, 500, 502, 503, 504],
        allowed_methods=["GET", "POST"]
    )
    
    session.mount('https://', HTTPAdapter(max_retries=retries))
    session.mount('http://', HTTPAdapter(max_retries=retries))
    
    return session

def paystack_initialize(email, amount, reference, callback_url, metadata=None):
    """
    Initialize a Paystack transaction with retry logic
    """
    paystack_secret = get_paystack_secret_key()
    
    if not paystack_secret:
        print("❌ ERROR: No Paystack secret key found")
        return None
    
    headers = {
        'Authorization': f'Bearer {paystack_secret}',
        'Content-Type': 'application/json',
    }
    
    try:
        amount = int(amount)
    except (TypeError, ValueError):
        print(f"❌ ERROR: Invalid amount format: {amount}")
        return None
    
    if amount <= 0:
        print(f"❌ ERROR: Invalid amount: {amount}")
        return None
    
    payload = {
        'email': email,
        'amount': amount,
        'reference': reference,
        'callback_url': callback_url,
        'metadata': metadata or {}
    }
    
    print(f"💰 Paystack payload: amount={amount}, email={email}, ref={reference}")
    
    max_retries = 3
    retry_delay = 2
    
    for attempt in range(max_retries):
        try:
            session = get_paystack_session()
            
            response = session.post(
                'https://api.paystack.co/transaction/initialize',
                json=payload,
                headers=headers,
                timeout=30
            )
            
            print(f"Paystack response status: {response.status_code}")
            
            if response.status_code == 200:
                response_data = response.json()
                if response_data.get('status'):
                    print("✅ Paystack initialization successful")
                else:
                    print(f"❌ Paystack error: {response_data.get('message')}")
                return response_data
            else:
                print(f"❌ Paystack HTTP error {response.status_code}: {response.text}")
                if attempt < max_retries - 1:
                    print(f"Retrying... ({attempt + 1}/{max_retries})")
                    time.sleep(retry_delay)
                    continue
                return None
                
        except requests.exceptions.Timeout:
            print(f"⏰ Paystack timeout (attempt {attempt + 1}/{max_retries})")
            if attempt < max_retries - 1:
                time.sleep(retry_delay)
                continue
            return None
            
        except requests.exceptions.ConnectionError as e:
            print(f"🔌 Paystack connection error: {e} (attempt {attempt + 1}/{max_retries})")
            if attempt < max_retries - 1:
                time.sleep(retry_delay)
                continue
            return None
            
        except Exception as e:
            print(f"❌ Paystack unexpected error: {e} (attempt {attempt + 1}/{max_retries})")
            if attempt < max_retries - 1:
                time.sleep(retry_delay)
                continue
            return None
    
    return None

def paystack_verify(reference):
    """
    Verify a Paystack transaction
    """
    paystack_secret = get_paystack_secret_key()
    
    if not paystack_secret:
        print("❌ ERROR: No Paystack secret key found")
        return None
    
    headers = {
        "Authorization": f"Bearer {paystack_secret}",
        "Content-Type": "application/json"
    }
    
    try:
        session = get_paystack_session()
        response = session.get(
            f"https://api.paystack.co/transaction/verify/{reference}",
            headers=headers,
            timeout=30
        )
        
        if response.status_code == 200:
            return response.json()
        else:
            print(f"❌ Paystack verify error: {response.status_code}")
            return None
            
    except Exception as e:
        print(f"❌ Paystack verify error: {e}")
        return None

def verify_paystack_signature(body, signature, secret):
    if not secret or not signature:
        return False
    expected = hmac.new(secret.encode(), body.encode(), hashlib.sha512).hexdigest()
    return hmac.compare_digest(expected, signature)