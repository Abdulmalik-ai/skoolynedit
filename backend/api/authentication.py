from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import InvalidToken

class CookieJWTAuthentication(JWTAuthentication):
    def authenticate(self, request):
        try:
            header = self.get_header(request)

            if header is not None:
                return super().authenticate(request)

            raw_token = request.COOKIES.get("skoolyn_token")

            if not raw_token:
                return None

            validated_token = self.get_validated_token(raw_token)

            return (
                self.get_user(validated_token),
                validated_token
            )

        except InvalidToken:
            return None

        except Exception:
            return None